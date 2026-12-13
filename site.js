const menuButton = document.querySelector(".menu");
const navigation = document.querySelector("#navigation");

menuButton.addEventListener("click", () => navigation.showModal());
navigation.querySelector(".close").addEventListener("click", () => navigation.close());
matchMedia("(max-width: 850px)").addEventListener("change", event => {
  if (!event.matches && navigation.open) navigation.close();
});

async function loadCorporateContent() {
  const list = document.querySelector(".news-list");
  if (!list) return;
  const isHome = !!document.querySelector("#news");
  const query = '*[_type == "news" && siteKey == "corporate" && defined(publishedAt) && publishedAt <= now()] | order(publishedAt desc)[0...'+(isHome?5:100)+']{title,category,publishedAt,externalUrl,"slug":slug.current,body}';
  try {
    const response = await fetch("https://39er4blx.apicdn.sanity.io/v2025-02-19/data/query/production?perspective=published&query="+encodeURIComponent(query));
    if (!response.ok) throw new Error("CMS unavailable");
    const {result} = await response.json();
    if (!Array.isArray(result)) return;
    const nodes = result.map(item => {
      const li=document.createElement("li"), a=document.createElement("a");
      let external=false;
      try { const url=new URL(item.externalUrl); if(url.protocol==="https:"||url.protocol==="http:"){a.href=url.href;external=true;} } catch {}
      if(!external) a.href="news.html?slug="+encodeURIComponent(item.slug||"");
      const time=document.createElement("time");time.dateTime=item.publishedAt;time.textContent=item.publishedAt.slice(0,10).replaceAll("-",".");
      for(const [cls,value] of [["news-category",item.category||"お知らせ"],["news-title",item.title],["news-arrow",external?"↗":"→"]]){
        const span=document.createElement("span");span.className=cls;span.textContent=value;if(cls==="news-arrow")span.setAttribute("aria-hidden","true");a.append(span);
      }
      a.prepend(time);li.append(a);return li;
    });
    const slug=new URLSearchParams(location.search).get("slug");
    if(!isHome && slug){
      const item=result.find(x=>x.slug===slug);
      if(item){const article=document.createElement("article"),h=document.createElement("h2"),p=document.createElement("p");h.textContent=item.title;p.textContent=item.body||"";p.style.whiteSpace="pre-wrap";article.append(h,p);list.replaceWith(article);return;}
    }
    list.replaceChildren(...nodes);
  } catch(error){console.warn("CMS news fallback",error);}
}
loadCorporateContent();
