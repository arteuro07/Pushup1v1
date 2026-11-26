const dialog = document.querySelector("#duel-dialog");
const openDuel = () => dialog?.showModal();
document.querySelector("#start-duel")?.addEventListener("click", openDuel);
document.querySelector("#create-duel")?.addEventListener("click", openDuel);

fetch("/api/health")
  .then((response) => response.ok ? response.json() : Promise.reject())
  .then((data) => {
    document.documentElement.dataset.api = data.ok ? "online" : "offline";
  })
  .catch(() => {
    document.documentElement.dataset.api = "offline";
  });
