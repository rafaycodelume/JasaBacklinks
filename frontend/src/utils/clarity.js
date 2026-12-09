let clarityInitialized = false;

export function initializeClarity() {
  const projectId = import.meta.env.VITE_CLARITY_ID?.trim();
  if (!projectId || clarityInitialized || typeof window === "undefined") return;

  clarityInitialized = true;
  window.clarity =
    window.clarity ||
    function clarityQueue(...args) {
      (window.clarity.q = window.clarity.q || []).push(args);
    };

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
  script.dataset.clarityProject = projectId;
  script.onerror = () => {
    clarityInitialized = false;
  };
  document.head.appendChild(script);
}
