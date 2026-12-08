// Inline script for <head>. Runs before first paint: a stored choice wins,
// otherwise the page follows the system theme. Lives in its own file so tests can run it.
export const themeScript = `(function(){var t=null;try{t=localStorage.getItem("theme")}catch(e){}var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)})()`;
