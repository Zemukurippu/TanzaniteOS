/* Tanzanite WorkShop ZIP installer v2: auto-detect one enclosing folder. */
window.TanzaniteInstaller = (() => {
  const CACHE = 'Tanzanite_WorkShop_Files_v1';
  const MAX_ZIP = 100 * 1024 * 1024, MAX_EXPANDED = 200 * 1024 * 1024, MAX_FILES = 3000;
  const utf8 = new TextDecoder('utf-8', {fatal:true});
  const desktopRoot = new URL('../', location.href);
  const cacheUrl = (id, path) => new URL('__tanzanite_files__/' + id + '/' + path, desktopRoot).href;
  const cachePrefix = new URL('__tanzanite_files__/', desktopRoot).pathname;
  function checkId(id) { if (!/^[a-z0-9-]{1,64}$/.test(id)) throw Error('不正なアプリID'); }
  function cleanName(name) {
    if (!name || name.startsWith('/') || name.includes('\\') || name.includes('\0') || /^[a-zA-Z]:/.test(name) || name.split('/').some(x=>x==='.'||x==='..')) throw Error('危険なZIP内パス');
    return name;
  }
  async function decompress(bytes, method) {
    if (method === 0) return bytes;
    if (method !== 8) throw Error('未対応のZIP圧縮方式');
    try {
      const ds = new DecompressionStream('deflate-raw');
      return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer());
    } catch { throw Error('このブラウザはZIP Deflate展開に対応していません'); }
  }
  function normalize(files) {
    if (files.has('index.html')) return files;
    const indexes = [...files.keys()].filter(p=>p.endsWith('/index.html'));
    if (indexes.length !== 1) throw Error('index.htmlの位置を一意に判定できません');
    const prefix = indexes[0].slice(0, -'index.html'.length);
    if (!prefix || [...files.keys()].some(p=>!p.startsWith(prefix))) throw Error('ZIP内のファイルが複数のルートに分かれています');
    const normalized = new Map();
    for (const [path, data] of files) {
      const name = path.slice(prefix.length);
      if (!name || normalized.has(name)) throw Error('ZIPのパスが重複しています');
      normalized.set(name, data);
    }
    return normalized;
  }
  async function extract(buffer) {
    if (buffer.byteLength > MAX_ZIP) throw Error('ZIPが100MBを超えています');
    const view = new DataView(buffer), bytes = new Uint8Array(buffer);
    let end = -1;
    for (let i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65557);i--) {
      if (view.getUint32(i,true)===0x06054b50 && i+22+view.getUint16(i+20,true)===buffer.byteLength) {end=i;break;}
    }
    if (end<0) throw Error('ZIP終端情報がありません');
    const count=view.getUint16(end+10,true), start=view.getUint32(end+16,true);
    if (count>MAX_FILES || count!==view.getUint16(end+8,true) || start===0xffffffff) throw Error('ZIP64・分割ZIPは未対応');
    let pos=start,total=0;const files=new Map();
    for(let i=0;i<count;i++) {
      if(pos+46>end || view.getUint32(pos,true)!==0x02014b50) throw Error('ZIP中央ディレクトリが不正');
      const flags=view.getUint16(pos+8,true),method=view.getUint16(pos+10,true);
      const packed=view.getUint32(pos+20,true),unpacked=view.getUint32(pos+24,true);
      const nameSize=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true),local=view.getUint32(pos+42,true);
      if(flags&1 || packed===0xffffffff || unpacked===0xffffffff) throw Error('暗号化ZIP・ZIP64は未対応');
      if(pos+46+nameSize+extra+comment>end) throw Error('ZIPヘッダーが範囲外');
      const name=cleanName(utf8.decode(bytes.slice(pos+46,pos+46+nameSize)));
      pos+=46+nameSize+extra+comment;
      if(name.endsWith('/')) continue;
      total+=unpacked;if(total>MAX_EXPANDED)throw Error('展開サイズが200MBを超えています');
      if(files.has(name))throw Error('重複ファイル名');
      if(local+30>buffer.byteLength || view.getUint32(local,true)!==0x04034b50)throw Error('ZIPローカルヘッダーが不正');
      const from=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
      if(from+packed>buffer.byteLength)throw Error('ZIPデータが範囲外');
      const data=await decompress(bytes.slice(from,from+packed),method);
      if(data.byteLength!==unpacked)throw Error('展開サイズが一致しません');
      files.set(name,data);
    }
    return normalize(files);
  }
  async function install(id, blob, sha256) {
    checkId(id);
    if(!/^[0-9a-f]{64}$/i.test(sha256))throw Error('SHA-256が必要です');
    const buffer=await blob.arrayBuffer();
    const digest=await crypto.subtle.digest('SHA-256',buffer);
    const actual=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
    if(actual!==sha256.toLowerCase())throw Error('SHA-256が一致しません');
    const files=await extract(buffer);
    if(!files.has('index.html'))throw Error('起動ファイル index.html がありません');
    const cache=await caches.open(CACHE);
    for(const req of await cache.keys()) if(new URL(req.url).pathname.startsWith(cachePrefix+id+'/'))await cache.delete(req);
    for(const [path,data] of files) {
      const ext=path.split('.').pop().toLowerCase();
      const mime={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',wav:'audio/wav'}[ext]||'application/octet-stream';
      await cache.put(cacheUrl(id,path),new Response(data,{headers:{'Content-Type':mime}}));
    }
    return {id,fileCount:files.size,bytes:[...files.values()].reduce((n,b)=>n+b.length,0)};
  }
  async function remove(id){checkId(id);const cache=await caches.open(CACHE);let n=0;for(const req of await cache.keys())if(new URL(req.url).pathname.startsWith(cachePrefix+id+'/')){await cache.delete(req);n++;}return n;}
  return Object.freeze({install,remove});
})();
