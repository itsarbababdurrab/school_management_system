/* Runs even when a deferred CDN script is still waiting to load. */
(() => {
  setTimeout(() => {
    const app = document.getElementById("app");
    if (!app || app.getAttribute("aria-busy") !== "true") return;
    const startup = app.querySelector(".startup");
    if (!startup) return;
    const message = document.createElement("p");
    message.className = "status error";
    message.textContent = "The application could not start in time. Make sure the project files are extracted together and the Firebase CDN is reachable.";
    const retry = document.createElement("button");
    retry.className = "secondary";
    retry.type = "button";
    retry.textContent = "Reload";
    retry.addEventListener("click", () => location.reload());
    startup.append(message, retry);
  }, 15000);
})();
