export const plneAlgorithm = async (fileContent, onProgress) => {
  const formData = new FormData();
  const blob = new Blob([fileContent], { type: "text/plain" });
  formData.append("file", blob, "data.txt");

  onProgress(10, "Envoi au solveur PLNE...");

  const response = await fetch("http://localhost:8000/solve-plne", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Erreur serveur: ${err}`);
  }

  const result = await response.json();
  onProgress(100, "Solution optimale trouvée !");

  return {
    selectedSites: result.selected_sites,
    numSelected: result.num_selected,
    status: result.status,
    time: result.time_seconds?.toFixed(2) || "N/A",
  };
};
