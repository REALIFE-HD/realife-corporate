const menuButton = document.querySelector(".menu");
const navigation = document.querySelector("#navigation");

menuButton.addEventListener("click", () => navigation.showModal());
navigation.querySelector(".close").addEventListener("click", () => navigation.close());
matchMedia("(max-width: 850px)").addEventListener("change", event => {
  if (!event.matches && navigation.open) navigation.close();
});
