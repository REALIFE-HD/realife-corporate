const menuButton = document.querySelector(".menu");
const navigation = document.querySelector("#navigation");

menuButton.addEventListener("click", () => navigation.showModal());
navigation.querySelector(".close").addEventListener("click", () => navigation.close());
matchMedia("(max-width: 850px)").addEventListener("change", event => {
  if (!event.matches && navigation.open) navigation.close();
});

const SANITY="https://39er4blx.apicdn.sanity.io/v2025-02-19/data/query/production";
const PAGE_SIZE=10;
async function sanity(query,params={}){
  const url=new URL(SANITY);
  url.searchParams.set("perspective","published");
  url.searchParams.set("query",query);
  for(const [k,v] of Object.entries(params)) url.searchParams.set("$"+k,JSON.stringify(v));
  const response=await fetch(url);
  if(!response.ok) throw new Error("CMS unavailable");
  return (await response.json()).result;
}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function fmtDate(iso){if(typeof iso!=="string"||!iso.trim())return "";return iso.slice(0,10).replaceAll("-",".");}
function safeUrl(value){try{const u=new URL(value);if(u.protocol==="https:"||u.protocol==="http:")return u.href;}catch{}return null;}
function safeArticleUrl(value){try{if(typeof value!=="string"||!value.trim())return null;const u=new URL(value,location.href);if(["https:","http:","mailto:","tel:"].includes(u.protocol))return u.href;}catch{}return null;}
function setMeta(title,description,image){
  document.title=title+" | 合同会社REALIFE";
  const set=(sel,attr,val)=>{if(!val)return;let m=document.head.querySelector(sel);if(!m){m=document.createElement("meta");m.setAttribute(attr[0],attr[1]);document.head.append(m);}m.setAttribute("content",val);};
  set('meta[name="description"]',["name","description"],description);
  set('meta[property="og:title"]',["property","og:title"],title+" | 合同会社REALIFE");
  set('meta[property="og:description"]',["property","og:description"],description);
  set('meta[property="og:image"]',["property","og:image"],image);
  let c=document.head.querySelector('link[rel="canonical"]');
  if(!c){c=document.createElement("link");c.rel="canonical";document.head.append(c);}
  const canonical = new URL(location.pathname, "https://realife-corporate.vercel.app");
  const slug = new URLSearchParams(location.search).get("slug");
  if (slug) canonical.searchParams.set("slug", slug);
  c.href = canonical.href;
}
function renderFilter(nav,categories,current,base){
  if(!nav) return;
  if(!categories.length){nav.hidden=true;return;}
  nav.hidden=false;
  const mk=(label,cat)=>{const a=el("a",cat===current?"is-current":"",label);a.href=base+(cat?"?category="+encodeURIComponent(cat):"");if(cat===current)a.setAttribute("aria-current","true");return a;};
  nav.replaceChildren(mk("すべて",""),...categories.map(c=>mk(c,c)));
}
function renderPager(nav,total,page,base,category){
  if(!nav) return;
  const pages=Math.ceil(total/PAGE_SIZE);
  if(pages<=1){nav.hidden=true;return;}
  nav.hidden=false;
  const link=(n,label)=>{const u=new URLSearchParams();if(category)u.set("category",category);if(n>1)u.set("page",n);const a=el("a",n===page?"is-current":"",label||String(n));a.href=base+(u.toString()?"?"+u:"");if(n===page)a.setAttribute("aria-current","page");return a;};
  const items=[];
  if(page>1)items.push(link(page-1,"前へ"));
  for(let n=1;n<=pages;n++)items.push(link(n));
  if(page<pages)items.push(link(page+1,"次へ"));
  nav.replaceChildren(...items);
}
function backButton(label,href){
  const back=el("a","button",label);back.href=href;
  const arrow=el("span",null,"→");arrow.setAttribute("aria-hidden","true");back.append(arrow);return back;
}
function newsRow(item){
  const li=el("li"),a=el("a");
  const ext=item.externalUrl?safeUrl(item.externalUrl):null;
  a.href=ext||"news.html?slug="+encodeURIComponent(item.slug||"");
  const date=fmtDate(item.publishedAt);
  const time=el("time",null,date);
  if(item.publishedAt)time.dateTime=item.publishedAt;
  const arrow=el("span","news-arrow",ext?"↗":"→");arrow.setAttribute("aria-hidden","true");
  a.append(time,el("span","news-category",item.category||"お知らせ"),el("span","news-title",item.title||"お知らせ"),arrow);
  li.append(a);return li;
}
const NEWS_BASE='_type=="news" && siteKey=="corporate" && defined(publishedAt) && publishedAt<=now()';
async function loadNews(){
  const list=document.querySelector(".news-list");
  if(!list) return;
  const isHome=!!document.querySelector("#news");
  const q=new URLSearchParams(location.search);
  try{
    if(isHome){
      const items=await sanity('*['+NEWS_BASE+'] | order(publishedAt desc)[0...5]{title,category,publishedAt,externalUrl,"slug":slug.current}');
      if(Array.isArray(items)) list.replaceChildren(...items.map(newsRow));
      return;
    }
    const slug=q.get("slug");
    if(slug){
      const item=await sanity('*['+NEWS_BASE+' && slug.current==$slug][0]{title,category,publishedAt,body}',{slug});
      if(item){
        const title=item.title||"お知らせ";
        const article=el("article","post");
        article.append(el("p","post-meta",fmtDate(item.publishedAt)+"　"+(item.category||"お知らせ")),el("h2",null,title));
        for(const para of String(item.body||"").split(/\n{2,}/).filter(Boolean)) article.append(el("p",null,para));
        article.append(backButton("お知らせ一覧へ戻る","news.html"));
        list.replaceWith(article);
        document.querySelector(".filter")?.remove();document.querySelector(".pager")?.remove();
        setMeta(title,String(item.body||"").replace(/\s+/g," ").slice(0,110));
        return;
      }
    }
    const category=q.get("category")||"";
    const page=Math.max(1,parseInt(q.get("page"),10)||1);
    const filter=category?' && category==$category':'';
    const params=category?{category}:{};
    const [items,total,cats]=await Promise.all([
      sanity('*['+NEWS_BASE+filter+'] | order(publishedAt desc)[$from...$to]{title,category,publishedAt,externalUrl,"slug":slug.current}',{...params,from:(page-1)*PAGE_SIZE,to:page*PAGE_SIZE}),
      sanity('count(*['+NEWS_BASE+filter+'])',params),
      sanity('array::unique(*['+NEWS_BASE+'].category)')
    ]);
    if(!Array.isArray(items)) return;
    if(items.length) list.replaceChildren(...items.map(newsRow));
    else list.replaceChildren(el("li","empty","該当するお知らせはありません。"));
    renderFilter(document.querySelector(".filter"),(cats||[]).filter(Boolean),category,"news.html");
    renderPager(document.querySelector(".pager"),total||0,page,"news.html",category);
  }catch(error){console.warn("CMS news fallback",error);}
}

/* INSIGHTS: Sanity "article" documents. Only published, dated articles are shown. */
const ART_BASE='_type=="article" && (!defined(siteKey) || siteKey=="corporate") && defined(slug.current) && defined(publishedAt) && publishedAt<=now()';
const ART_FIELDS='title,"slug":slug.current,publishedAt,"updatedAt":_updatedAt,category,"excerpt":summary,seoDescription,"author":select(defined(author->name)=>author->name,author),"thumb":thumbnail.asset->url,"thumbAlt":thumbnail.alt';
const BODY_FIELD='"body":body[]{...,_type=="image"=>{"url":asset->url,alt}}';
function articleRow(item){
  const li=el("li"),a=el("a");a.href="insights.html?slug="+encodeURIComponent(item.slug);
  if(item.thumb){const img=el("img");img.src=item.thumb+"?w=480&fit=max&auto=format";img.alt=item.thumbAlt||"";img.loading="lazy";a.append(img);}
  const box=el("div");
  const time=el("time",null,fmtDate(item.publishedAt));time.dateTime=item.publishedAt;
  box.append(time,el("span","news-category",item.category||"記事"),el("strong",null,item.title));
  if(item.excerpt)box.append(el("p",null,item.excerpt));
  a.append(box);li.append(a);return li;
}
function renderSpans(block){
  const defs=Object.fromEntries((block.markDefs||[]).map(d=>[d._key,d]));
  const out=[];
  for(const child of block.children||[]){
    if(child._type!=="span"||!child.text)continue;
    let node=document.createTextNode(child.text);
    for(const mark of child.marks||[]){
      const def=defs[mark];
      if(def&&def._type==="link"){const href=safeArticleUrl(def.href);if(href){const a=el("a");a.href=href;a.rel="noopener";a.append(node);node=a;}}
      else if(mark==="strong"){const e=el("strong");e.append(node);node=e;}
      else if(mark==="em"){const e=el("em");e.append(node);node=e;}
    }
    out.push(node);
  }
  return out;
}
function renderBlocks(body){
  const frag=document.createDocumentFragment();
  if(typeof body==="string"){for(const p of body.split(/\n{2,}/).filter(Boolean))frag.append(el("p",null,p));return frag;}
  if(!Array.isArray(body))return frag;
  let list=null,listTag="";
  for(const b of body){
    if(b._type==="image"&&b.url){list=null;const fig=el("figure","post-figure"),img=el("img");img.src=b.url+"?w=1200&fit=max&auto=format";img.alt=b.alt||"";img.loading="lazy";fig.append(img);frag.append(fig);continue;}
    if(b._type!=="block")continue;
    const nodes=renderSpans(b);
    if(!nodes.length)continue;
    if(b.listItem){
      const tag=b.listItem==="number"?"ol":"ul";
      if(!list||listTag!==tag){list=el(tag);listTag=tag;frag.append(list);}
      const li=el("li");li.append(...nodes);list.append(li);continue;
    }
    list=null;
    const tag={h2:"h2",h3:"h3",h4:"h4",blockquote:"blockquote"}[b.style]||"p";
    const e=el(tag);e.append(...nodes);frag.append(e);
  }
  return frag;
}
async function loadInsights(){
  const home=document.querySelector("#insights");
  const list=document.querySelector(".insight-list");
  if(!list)return;
  const q=new URLSearchParams(location.search);
  const empty=()=>list.replaceChildren(el("li","empty",list.dataset.empty||"公開中の記事はありません。"));
  try{
    if(home){
      const items=await sanity('*['+ART_BASE+'] | order(publishedAt desc)[0...3]{'+ART_FIELDS+'}');
      if(Array.isArray(items)&&items.length){list.replaceChildren(...items.map(articleRow));home.hidden=false;}
      return;
    }
    const slug=q.get("slug");
    if(slug){
      const item=await sanity('*['+ART_BASE+' && slug.current==$slug][0]{'+ART_FIELDS+','+BODY_FIELD+'}',{slug});
      if(item){
        const related=await sanity('*['+ART_BASE+' && slug.current!=$slug && category==$cat] | order(publishedAt desc)[0...3]{'+ART_FIELDS+'}',{slug,cat:item.category||""});
        const article=el("article","post");
        const upd=item.updatedAt&&item.updatedAt.slice(0,10)!==item.publishedAt.slice(0,10)?"　更新 "+fmtDate(item.updatedAt):"";
        const by=typeof item.author==="string"&&item.author?"　"+item.author:"";
        article.append(el("p","post-meta",fmtDate(item.publishedAt)+upd+"　"+(item.category||"記事")+by),el("h2",null,item.title));
        if(item.thumb){const img=el("img","post-thumb");img.src=item.thumb+"?w=1200&fit=max&auto=format";img.alt=item.thumbAlt||"";article.append(img);}
        article.append(renderBlocks(item.body));
        if(related&&related.length){const ul=el("ul","insight-list");ul.append(...related.map(articleRow));article.append(el("h3",null,"関連記事"),ul);}
        article.append(backButton("記事一覧へ戻る","insights.html"));
        list.replaceWith(article);document.querySelector(".filter")?.remove();document.querySelector(".pager")?.remove();
        setMeta(item.title,item.seoDescription||item.excerpt||item.title,item.thumb);
        return;
      }
    }
    const category=q.get("category")||"";
    const page=Math.max(1,parseInt(q.get("page"),10)||1);
    const filter=category?' && category==$category':'';
    const params=category?{category}:{};
    const base='*['+ART_BASE+filter+']';
    const [items,total,cats]=await Promise.all([
      sanity(base+' | order(publishedAt desc)[$from...$to]{'+ART_FIELDS+'}',{...params,from:(page-1)*PAGE_SIZE,to:page*PAGE_SIZE}),
      sanity('count('+base+')',params),
      sanity('array::unique(*['+ART_BASE+'].category)')
    ]);
    if(Array.isArray(items)&&items.length)list.replaceChildren(...items.map(articleRow));else empty();
    renderFilter(document.querySelector(".filter"),(cats||[]).filter(Boolean),category,"insights.html");
    renderPager(document.querySelector(".pager"),total||0,page,"insights.html",category);
  }catch(error){console.warn("CMS insights unavailable",error);if(!home)list.replaceChildren(el("li","empty","記事を読み込めませんでした。時間をおいて再度お試しください。"));}
}
loadNews();
loadInsights();
