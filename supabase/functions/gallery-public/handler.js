const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const headers = {'Access-Control-Allow-Origin':'*','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
// Le immagini pubblicate si possono tenere in cache per 5 minuti: il ritiro di un'opera resta rapido,
// ma il browser smette di riscaricare tutto a ogni visita (prima: no-store, 58 MB al telefono).
const IMAGE_CACHE = 'public, max-age=300';
const SIZES = new Set(['320','768']);
const json = (value, status=200) => new Response(JSON.stringify(value), {status,headers:{...headers,'Content-Type':'application/json'}});
export function createPublicGallery({url,serviceKey,publicKey,fetchImpl=fetch}) {
  const apiHeaders = {apikey:serviceKey,Authorization:`Bearer ${serviceKey}`};
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'apikey, range'}});
    if (request.method !== 'GET') return json({error:'Method not allowed'},405);
    // This publishable application key identifies public gallery requests. It
    // never grants administrator access; publication checks still gate images.
    if (publicKey && (request.headers.get('apikey') || new URL(request.url).searchParams.get('apikey')) !== publicKey) return json({error:'Invalid application key'},401);
    if (!url || !serviceKey) return json({error:'Archive unavailable'},503);
    const path = new URL(request.url).pathname.split('/gallery-public/')[1] || '';
    try {
      if (path === 'catalogue') {
        const response = await fetchImpl(`${url}/rest/v1/gallery_artworks?published=eq.true&select=id,title,description,credit,hall_index,wall_slot,room_slug,updated_at&order=created_at.asc&limit=201`,{headers:apiHeaders,signal:AbortSignal.timeout(10000)});
        if (!response.ok) throw Error();
        const rows = await response.json();
        if (!Array.isArray(rows) || rows.length > 200) throw Error();
        const base = `${url}/functions/v1/gallery-public/image/`;
        const image = (id,w) => base + id + (publicKey ? `?apikey=${encodeURIComponent(publicKey)}` : '') + (w ? `${publicKey?'&':'?'}w=${w}` : '');
        const works = rows.map(row=>({id:row.id,title:row.title,description:row.description,credit:row.credit,collection:'atelier',medium:'Fotografia digitale',hallIndex:row.hall_index,wallSlot:row.wall_slot,roomSlug:row.room_slug || null,image:image(row.id),preview:image(row.id),mobilePreview:image(row.id,768),thumbnail:image(row.id,320)}));
        const videoResponse=await fetchImpl(`${url}/rest/v1/gallery_videos?published=eq.true&select=id,title,hall_index,updated_at&order=created_at.asc&limit=201`,{headers:apiHeaders,signal:AbortSignal.timeout(10000)});
        if(!videoResponse.ok)throw Error();
        const videoRows=await videoResponse.json();if(!Array.isArray(videoRows)||videoRows.length>200)throw Error();
        const videos=videoRows.map(row=>({id:row.id,title:row.title,hallIndex:row.hall_index,url:`${url}/functions/v1/gallery-public/video/${row.id}${publicKey?'?apikey='+encodeURIComponent(publicKey):''}`}));
        return json({works,videos,collections:[{id:'atelier',title:'UnconventionArt',description:'La collezione fotografica.',color:'#b99363'}],hero:works[0]?.image || null,revision:[...rows,...videoRows].map(r=>`${r.id}:${r.updated_at}`).join('|')});
      }
      const parts = path.split('/');
      if(parts.length===2 && parts[0]==='video' && idPattern.test(parts[1])) {
        const id=parts[1], response=await fetchImpl(`${url}/rest/v1/gallery_videos?id=eq.${id}&published=eq.true&select=id,video_path`,{headers:apiHeaders,signal:AbortSignal.timeout(10000)});
        if(!response.ok)throw Error();const rows=await response.json();
        if(rows.length!==1||rows[0].id!==id||![`${id}/clip.mp4`,`${id}/clip.webm`].includes(rows[0].video_path))return json({error:'Not found'},404);
        const range=request.headers.get('range');if(range&&!/^bytes=\d*-\d*$/.test(range))return json({error:'Invalid range'},416);
        const media=await fetchImpl(`${url}/storage/v1/object/authenticated/gallery-videos/${rows[0].video_path}`,{headers:{...apiHeaders,...(range?{Range:range}:{})},signal:AbortSignal.timeout(30000)});
        if(media.status===416)return new Response(null,{status:416,headers:{...headers,'Content-Range':media.headers.get('content-range')||'bytes */0'}});
        if(!media.ok)throw Error();
        const out={...headers,'Content-Type':rows[0].video_path.endsWith('.mp4')?'video/mp4':'video/webm','Accept-Ranges':'bytes','Access-Control-Expose-Headers':'Content-Range, Content-Length, Accept-Ranges'};
        for(const name of ['content-range','content-length'])if(media.headers.has(name))out[name]=media.headers.get(name);
        return new Response(media.body,{status:media.status,headers:out});
      }
      if (parts.length !== 2 || parts[0] !== 'image' || !idPattern.test(parts[1])) return json({error:'Not found'},404);
      const id = parts[1];
      const response = await fetchImpl(`${url}/rest/v1/gallery_artworks?id=eq.${id}&published=eq.true&select=id,preview_path,owner_user_id`,{headers:apiHeaders,signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw Error();
      const rows = await response.json();
      if (rows.length !== 1 || rows[0].id !== id) return json({error:'Not found'},404);
      const row=rows[0], expected=row.owner_user_id && idPattern.test(row.owner_user_id) ? `${row.owner_user_id}/${id}/preview.jpg` : `${id}/preview.jpg`;
      if(row.preview_path !== expected) return json({error:'Not found'},404);
      // Versioni ridotte (preview-768.jpg, preview-320.jpg accanto a preview.jpg), se l'atelier le ha create;
      // altrimenti si serve la preview normale. Mai l'originale.
      const size = new URL(request.url).searchParams.get('w');
      let photo = null;
      if (SIZES.has(size)) {
        photo = await fetchImpl(`${url}/storage/v1/object/authenticated/gallery-previews/${expected.replace(/preview\.jpg$/,`preview-${size}.jpg`)}`,{headers:apiHeaders,signal:AbortSignal.timeout(15000)});
        if (!photo.ok) photo = null;
      }
      photo ||= await fetchImpl(`${url}/storage/v1/object/authenticated/gallery-previews/${expected}`,{headers:apiHeaders,signal:AbortSignal.timeout(15000)});
      if (!photo.ok) throw Error();
      const bytes = await photo.arrayBuffer();
      if (bytes.byteLength > 4194304 || new Uint8Array(bytes)[0] !== 255 || new Uint8Array(bytes)[1] !== 216) throw Error();
      const etag = `"${id}-${size||'p'}-${bytes.byteLength}"`;
      const cached = {...headers,'Cache-Control':IMAGE_CACHE,ETag:etag};
      if (request.headers.get('if-none-match') === etag) return new Response(null,{status:304,headers:cached});
      return new Response(bytes,{headers:{...cached,'Content-Type':'image/jpeg','Content-Disposition':'inline'}});
    } catch { return json({error:'Archive temporarily unavailable'},503); }
  };
}
