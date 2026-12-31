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
function fmtDate(iso){if(typeof iso!=="string"||!iso.trim())return "";const d=new Date(iso);return (isNaN(d)?iso:new Date(d.getTime()+9*3600000).toISOString()).slice(0,10).replaceAll("-",".");} // 日本時間の日付
function safeUrl(value){try{const u=new URL(value);if(u.protocol==="https:"||u.protocol==="http:")return u.href;}catch{}return null;}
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
function newsRow(item){
  const li=el("li"),a=el("a");
  const ext=item.externalUrl?safeUrl(item.externalUrl):null;
  a.href=ext||"news.html?slug="+encodeURIComponent(item.slug||"");
  const date=fmtDate(item.publishedAt);
  const time=el("time",null,date);
  if(item.publishedAt)time.dateTime=item.publishedAt;
  const arrow=el("span","news-arrow","→");arrow.setAttribute("aria-hidden","true");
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
      const items=await sanity('*['+NEWS_BASE+'] | order(publishedAt desc)[0...3]{title,category,publishedAt,externalUrl,"slug":slug.current}');
      if(Array.isArray(items)) list.replaceChildren(...items.map(newsRow));
      return;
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
const ART_FIELDS='title,"slug":slug.current,publishedAt,category,"excerpt":summary,"thumb":thumbnail.asset->url,"thumbAlt":thumbnail.alt';
function articleRow(item){
  const li=el("li"),a=el("a");a.href="insights.html?slug="+encodeURIComponent(item.slug);
  if(item.thumb){const img=el("img");img.src=item.thumb+"?w=480&fit=max&auto=format";img.alt=item.thumbAlt||"";img.loading="lazy";a.append(img);}
  const box=el("div");
  const time=el("time",null,fmtDate(item.publishedAt));time.dateTime=item.publishedAt;
  box.append(time,el("span","news-category",item.category||"記事"),el("strong",null,item.title));
  if(item.excerpt)box.append(el("p",null,item.excerpt));
  a.append(box);li.append(a);return li;
}
function articleCard(item){
  const li=el("li"),a=el("a");a.href="insights.html?slug="+encodeURIComponent(item.slug);
  const fig=el("div","card-thumb");
  if(item.thumb){const img=el("img");img.src=item.thumb+"?w=640&fit=max&auto=format";img.alt=item.thumbAlt||"";img.loading="lazy";fig.append(img);}
  else fig.classList.add("is-empty");
  const body=el("div","card-body");
  const meta=el("p","card-meta");
  const time=el("time",null,fmtDate(item.publishedAt));time.dateTime=item.publishedAt;
  meta.append(time,el("span","news-category",item.category||"記事"));
  body.append(meta,el("strong",null,item.title));
  if(item.excerpt)body.append(el("p","card-excerpt",item.excerpt));
  a.append(fig,body);li.append(a);return li;
}
async function loadInsights(){
  const home=document.querySelector("#insights");
  const list=document.querySelector(".insight-list,.insight-cards");
  if(!list)return;
  const q=new URLSearchParams(location.search);
  const empty=()=>list.replaceChildren(el("li","empty",list.dataset.empty||"公開中の記事はありません。"));
  try{
    if(home){
      const items=await sanity('*['+ART_BASE+'] | order(publishedAt desc)[0...3]{'+ART_FIELDS+'}');
      if(Array.isArray(items)&&items.length){list.replaceChildren(...items.map(articleCard));home.hidden=false;}
      return;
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

/* back-to-top button */
(function(){
  const a=document.createElement("a");
  a.className="to-top";a.href="#main";a.setAttribute("aria-label","ページの先頭へ戻る");
  a.innerHTML='<span aria-hidden="true">↑</span>Page top';
  const footer=document.querySelector(".footer .wrap");
  if (!footer) return;
  footer.append(a);
  const toggle=()=>a.classList.toggle("is-visible",window.scrollY>600);
  addEventListener("scroll",toggle,{passive:true});toggle();
})();

;(() => {
// REA-1720: the latest tagged entry replaces all four values, never mix campaigns.
function attribution() {
  const key = 'realife.utm.v1'
  const fields = {
    utm_source: /^(google|yahoo|bing|instagram|facebook|meta|line|x|youtube|tiktok|postiz|threads|newsletter|linkedin)$/i,
    utm_medium: /^(social|organic|paid_social|cpc|email|referral|display|paid|qr|video)$/i,
    utm_campaign: /^(CONTENT|CAMPAIGN|CMP|FLOOR|PET|POST|REA)[_-][0-9]{1,8}$/i,
    utm_content: /^(CONTENT|CAMPAIGN|CMP|FLOOR|PET|POST|REA)[_-][0-9]{1,8}$/i,
  }
  function parse(search) {
    const q = new URLSearchParams(search)
    const tags = new URLSearchParams()
    for (const [k, rule] of Object.entries(fields)) {
      const v = q.get(k)
      if (v && q.getAll(k).length === 1 && rule.test(v)) {
        tags.set(k, k === 'utm_source' || k === 'utm_medium' ? v.toLowerCase() : v.toUpperCase())
      }
    }
    return tags
  }
  const fresh = parse(location.search)
  try {
    const now = Date.now()
    if (fresh.size) sessionStorage.setItem(key, JSON.stringify([now, fresh.toString()]))
    else if (Object.keys(fields).some(k => new URLSearchParams(location.search).has(k))) sessionStorage.removeItem(key)
    else {
      const [time, data] = JSON.parse(sessionStorage.getItem(key) || '[]')
      if (Number.isFinite(time) && time <= now && now-time < 1800000 && typeof data === 'string') return parse(data)
      sessionStorage.removeItem(key)
    }
  } catch { /* storage may be disabled */ }
  return fresh
}
  const tags = attribution()
  if (!tags.size) return
  const base = 'https://erp.realife-coating.com/corporate-inquiry/new'
  for (const el of document.querySelectorAll('iframe[src],a[href]')) {
    const attr = el.tagName === 'IFRAME' ? 'src' : 'href'
    if (el.getAttribute(attr) === base) el.setAttribute(attr,base+'?'+tags)
  }
})();


// A small blue circle follows desktop mouse movement; it never intercepts clicks.
;(function initPointerFollower(){
  const supported=matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  if(!supported.matches) return;
  const dot=document.createElement("div");
  dot.className="site-cursor-dot";
  dot.setAttribute("aria-hidden","true");
  document.body.appendChild(dot);
  let frame=0,x=0,y=0,targetX=0,targetY=0,isLink=false,visible=false;
  function hide(){
    if(frame){cancelAnimationFrame(frame);frame=0;}
    visible=false;
    dot.classList.remove("is-visible","is-link");
  }
  function render(){
    frame=0;
    const dx=targetX-x,dy=targetY-y;
    const settled=Math.hypot(dx,dy)<.35;
    if(settled){x=targetX;y=targetY;}
    else{x+=dx*.55;y+=dy*.55;}
    dot.style.transform="translate3d("+ (x-5) +"px,"+ (y-5) +"px,0)";
    dot.classList.toggle("is-link",isLink);
    dot.classList.add("is-visible");
    if(!settled)frame=requestAnimationFrame(render);
  }
  document.addEventListener("pointermove",event=>{
    if(!supported.matches||event.pointerType!=="mouse"){hide();return;}
    const target=event.target instanceof Element?event.target:null;
    if(!target||target.closest("input,textarea,select,[contenteditable=true],dialog[open]")){hide();return;}
    targetX=event.clientX;targetY=event.clientY;
    if(!visible){x=targetX;y=targetY;visible=true;}
    isLink=!!target.closest("a[href],button:not(:disabled),[role=button]");
    if(!frame)frame=requestAnimationFrame(render);
  },{passive:true});
  document.documentElement.addEventListener("pointerleave",hide);
  window.addEventListener("blur",hide);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)hide();});
  document.addEventListener("keydown",hide);
  supported.addEventListener("change",hide);
})();
