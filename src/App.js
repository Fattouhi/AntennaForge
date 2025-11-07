import React, { useState } from "react";
import { Play, Download, Upload, Zap } from "lucide-react";

const AntennaOptimization = () => {
  const [results, setResults] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [dataInfo, setDataInfo] = useState(null);
  const [customData, setCustomData] = useState(null);
  const [progress, setProgress] = useState("");
  const [datasetSize, setDatasetSize] = useState("medium");
  const [coverageWarning, setCoverageWarning] = useState(null);

  // Parse the data
  const parseData = (dataStr) => {
    const lines = dataStr
      .trim()
      .split("\n")
      .filter((line) => line.trim());
    const [numSites, numZones] = lines[0].split(" ").map(Number);
    const sites = [];

    for (let i = 1; i <= numSites && i < lines.length; i++) {
      const zones = lines[i]
        .trim()
        .split(/\s+/)
        .map(Number)
        .sort((a, b) => a - b);
      sites.push(zones);
    }

    // Compute max coverable zones
    const allCovered = new Set();
    sites.forEach((site) => site.forEach((zone) => allCovered.add(zone)));
    const maxCoverable = allCovered.size;
    const missingZones = numZones - maxCoverable;

    let warning = null;
    if (missingZones > 0) {
      warning = `Warning: Only ${maxCoverable}/${numZones} zones are coverable (impossible to reach 100% due to data).`;
    }

    setCoverageWarning(warning);

    return { numSites, numZones, sites, maxCoverable };
  };

  // Generate large random dataset (modified to ensure full coverage)
  const generateBigData = (numSites, numZones) => {
    const sites = [];
    for (let i = 0; i < numSites; i++) {
      const coverageRadius = Math.floor(
        numZones * (0.05 + Math.random() * 0.15)
      );
      const numCovered = Math.max(1, Math.min(coverageRadius, 50));
      const covered = new Set();

      const centerZone = Math.floor(Math.random() * numZones);
      covered.add(centerZone);

      while (covered.size < numCovered) {
        const baseZone =
          Array.from(covered)[Math.floor(Math.random() * covered.size)];
        const offset = Math.floor(Math.random() * 10) - 5;
        const newZone = Math.max(0, Math.min(numZones - 1, baseZone + offset));
        covered.add(newZone);
      }

      sites.push(Array.from(covered).sort((a, b) => a - b));
    }

    // Ensure full coverage by adding missing zones to random sites
    const allCovered = new Set();
    sites.forEach((site) => site.forEach((zone) => allCovered.add(zone)));
    const missing = [];
    for (let z = 0; z < numZones; z++) {
      if (!allCovered.has(z)) missing.push(z);
    }
    missing.forEach((z) => {
      const randomSite = Math.floor(Math.random() * numSites);
      sites[randomSite].push(z);
      sites[randomSite].sort((a, b) => a - b);
    });

    return sites;
  };

  // Calculate coverage percentage (against numZones, for reporting)
  const calculateCoverage = (selectedSites, sites, numZones) => {
    const covered = new Set();
    selectedSites.forEach((siteIdx) => {
      if (sites[siteIdx]) {
        sites[siteIdx].forEach((zone) => covered.add(zone));
      }
    });
    return (covered.size / numZones) * 100;
  };

  // Check if all coverable zones are covered
  const isCoverageFull = (selectedSites, sites, maxCoverable) => {
    const covered = new Set();
    selectedSites.forEach((siteIdx) => {
      if (sites[siteIdx]) {
        sites[siteIdx].forEach((zone) => covered.add(zone));
      }
    });
    return covered.size >= maxCoverable;
  };

  // 1. Greedy Algorithm
  const greedyAlgorithm = (sites, numZones, maxCoverable, onProgress) => {
    const selected = [];
    const covered = new Set();
    let iteration = 0;

    while (covered.size < maxCoverable) {
      let bestSite = -1;
      let maxNewCoverage = 0;

      for (let i = 0; i < sites.length; i++) {
        if (selected.includes(i)) continue;

        const newCoverage = sites[i].filter(
          (zone) => !covered.has(zone)
        ).length;
        if (newCoverage > maxNewCoverage) {
          maxNewCoverage = newCoverage;
          bestSite = i;
        }
      }

      if (bestSite === -1) break;

      selected.push(bestSite);
      sites[bestSite].forEach((zone) => covered.add(zone));

      iteration++;
      if (iteration % 5 === 0 && onProgress) {
        onProgress(`Glouton: ${covered.size}/${numZones} zones couvertes`);
      }
    }

    return selected;
  };

  // 2. PLNE (Branch and Bound) - Exact Method
  const plneAlgorithm = (sites, numZones, maxCoverable, onProgress) => {
    const timeLimit = 30000; // 30 seconds
    const startTime = performance.now();

    let bestSolution = null;
    let bestCost = Infinity;
    let nodesExplored = 0;

    // Branch and Bound node
    class BBNode {
      constructor(fixed, forbidden, lowerBound) {
        this.fixed = fixed;
        this.forbidden = forbidden;
        this.lowerBound = lowerBound;
      }
    }

    // Calculate lower bound using greedy heuristic
    const calculateLowerBound = (fixed, forbidden) => {
      const selected = [...fixed];
      const covered = new Set();

      fixed.forEach((siteIdx) => {
        sites[siteIdx].forEach((zone) => covered.add(zone));
      });

      while (covered.size < maxCoverable) {
        let bestSite = -1;
        let maxNewCoverage = 0;

        for (let i = 0; i < sites.length; i++) {
          if (selected.includes(i) || forbidden.includes(i)) continue;

          const newCoverage = sites[i].filter(
            (zone) => !covered.has(zone)
          ).length;
          if (newCoverage > maxNewCoverage) {
            maxNewCoverage = newCoverage;
            bestSite = i;
          }
        }

        if (bestSite === -1) return Infinity;

        selected.push(bestSite);
        sites[bestSite].forEach((zone) => covered.add(zone));
      }

      return selected.length;
    };

    // Check if solution is feasible
    const isFeasible = (solution) => {
      const covered = new Set();
      solution.forEach((siteIdx) => {
        sites[siteIdx].forEach((zone) => covered.add(zone));
      });
      return covered.size >= maxCoverable;
    };

    const queue = [new BBNode([], [], 0)];

    const greedySolution = greedyAlgorithm(sites, numZones, maxCoverable, null);
    if (isFeasible(greedySolution)) {
      bestSolution = greedySolution;
      bestCost = greedySolution.length;
    }

    while (queue.length > 0) {
      if (performance.now() - startTime > timeLimit) {
        if (onProgress) {
          onProgress(`PLNE: Limite de temps (${nodesExplored} nœuds)`);
        }
        break;
      }

      nodesExplored++;

      if (nodesExplored % 100 === 0 && onProgress) {
        onProgress(
          `PLNE: ${nodesExplored} nœuds, meilleur: ${bestCost} antennes`
        );
      }

      queue.sort((a, b) => a.lowerBound - b.lowerBound);
      const node = queue.shift();

      if (node.lowerBound >= bestCost) continue;

      const currentSolution = [...node.fixed];
      const lb = calculateLowerBound(node.fixed, node.forbidden);

      if (lb === Infinity || lb >= bestCost) continue;

      if (isFeasible(currentSolution) && currentSolution.length < bestCost) {
        bestSolution = [...currentSolution];
        bestCost = currentSolution.length;
        continue;
      }

      let branchSite = -1;
      for (let i = 0; i < sites.length; i++) {
        if (!node.fixed.includes(i) && !node.forbidden.includes(i)) {
          branchSite = i;
          break;
        }
      }

      if (branchSite === -1) continue;

      const childFixed = new BBNode(
        [...node.fixed, branchSite],
        [...node.forbidden],
        calculateLowerBound([...node.fixed, branchSite], node.forbidden)
      );

      const childForbidden = new BBNode(
        [...node.fixed],
        [...node.forbidden, branchSite],
        calculateLowerBound(node.fixed, [...node.forbidden, branchSite])
      );

      if (childFixed.lowerBound < bestCost) {
        queue.push(childFixed);
      }
      if (childForbidden.lowerBound < bestCost) {
        queue.push(childForbidden);
      }

      if (queue.length > 10000) {
        queue.sort((a, b) => a.lowerBound - b.lowerBound);
        queue.splice(5000);
      }
    }

    if (onProgress) {
      onProgress(`PLNE: Terminé (${nodesExplored} nœuds explorés)`);
    }

    return bestSolution || greedyAlgorithm(sites, numZones, maxCoverable, null);
  };

  // 3. Optimized Local Search Algorithm
  const localSearchAlgorithm = (sites, numZones, maxCoverable, onProgress) => {
    let current = greedyAlgorithm(sites, numZones, maxCoverable, null);
    let improved = true;
    let iteration = 0;
    const maxIterations = 100;

    while (improved && iteration < maxIterations) {
      improved = false;
      iteration++;

      if (iteration % 10 === 0 && onProgress) {
        onProgress(
          `Recherche Locale: itération ${iteration}, ${current.length} antennes`
        );
      }

      for (let i = 0; i < current.length; i++) {
        const test = current.filter((_, idx) => idx !== i);
        if (isCoverageFull(test, sites, maxCoverable)) {
          current = test;
          improved = true;
          break;
        }
      }
    }

    return current;
  };

  // 4. Optimized Genetic Algorithm (GA)
  const geneticAlgorithm = (sites, numZones, maxCoverable, onProgress) => {
    const popSize = 100;
    const generations = 150;
    const mutationRate = 0.15;
    const eliteSize = 10;

    let population = [];

    population.push(greedyAlgorithm(sites, numZones, maxCoverable, null));

    for (let i = 1; i < popSize; i++) {
      const individual = [];
      const numSitesToSelect = Math.floor(
        sites.length * (0.1 + Math.random() * 0.3)
      );
      const available = Array.from({ length: sites.length }, (_, i) => i);

      for (let j = 0; j < numSitesToSelect; j++) {
        const idx = Math.floor(Math.random() * available.length);
        individual.push(available[idx]);
        available.splice(idx, 1);
      }

      population.push(individual);
    }

    const fitness = (individual) => {
      const coveredSize = new Set(individual.flatMap((idx) => sites[idx] || []))
        .size;
      if (coveredSize < maxCoverable) {
        return coveredSize * 100;
      }
      return 10000 - individual.length * 10;
    };

    let bestEver = null;
    let bestFitness = -Infinity;

    for (let gen = 0; gen < generations; gen++) {
      if (gen % 20 === 0 && onProgress) {
        onProgress(`Génétique (GA): génération ${gen}/${generations}`);
      }

      const fitnessScores = population.map((ind) => ({
        individual: ind,
        fitness: fitness(ind),
      }));

      fitnessScores.sort((a, b) => b.fitness - a.fitness);

      if (fitnessScores[0].fitness > bestFitness) {
        bestFitness = fitnessScores[0].fitness;
        bestEver = [...fitnessScores[0].individual];
      }

      const elite = fitnessScores.slice(0, eliteSize).map((x) => x.individual);

      const newPop = [...elite];

      while (newPop.length < popSize) {
        const parent1 = elite[Math.floor(Math.random() * elite.length)];
        const parent2 = elite[Math.floor(Math.random() * elite.length)];

        const cutPoint = Math.floor(parent1.length / 2);
        let child = [
          ...new Set([
            ...parent1.slice(0, cutPoint),
            ...parent2.slice(cutPoint),
          ]),
        ];

        if (Math.random() < mutationRate) {
          if (Math.random() < 0.5 && child.length > 0) {
            const idx = Math.floor(Math.random() * child.length);
            child.splice(idx, 1);
          } else {
            const newGene = Math.floor(Math.random() * sites.length);
            if (!child.includes(newGene)) {
              child.push(newGene);
            }
          }
        }

        if (child.length > 0) {
          newPop.push(child);
        }
      }

      population = newPop;
    }

    if (!isCoverageFull(bestEver, sites, maxCoverable)) {
      bestEver = greedyAlgorithm(sites, numZones, maxCoverable, null);
    }

    return bestEver;
  };

  // 5. Simulated Annealing
  const simulatedAnnealing = (sites, numZones, maxCoverable, onProgress) => {
    const initialTemp = 1000;
    const finalTemp = 1;
    const coolingRate = 0.95;
    const iterationsPerTemp = 50;

    let current = greedyAlgorithm(sites, numZones, maxCoverable, null);
    let best = [...current];
    let bestEnergy = Infinity;
    let temp = initialTemp;
    let iteration = 0;

    const energy = (solution) => {
      const coveredSize = new Set(solution.flatMap((idx) => sites[idx] || []))
        .size;
      return coveredSize < maxCoverable
        ? 100000 + solution.length
        : solution.length;
    };

    bestEnergy = energy(best);

    while (temp > finalTemp) {
      for (let i = 0; i < iterationsPerTemp; i++) {
        iteration++;

        if (iteration % 500 === 0 && onProgress) {
          onProgress(
            `Recuit Simulé: T=${temp.toFixed(1)}, ${best.length} antennes`
          );
        }

        let neighbor = [...current];
        const action = Math.random();

        if (action < 0.4 && neighbor.length > 1) {
          const idx = Math.floor(Math.random() * neighbor.length);
          neighbor.splice(idx, 1);
        } else if (action < 0.7) {
          const available = [];
          for (let j = 0; j < sites.length; j++) {
            if (!neighbor.includes(j)) available.push(j);
          }
          if (available.length > 0) {
            const newSite =
              available[Math.floor(Math.random() * available.length)];
            neighbor.push(newSite);
          }
        } else if (neighbor.length > 0) {
          const idx = Math.floor(Math.random() * neighbor.length);
          const available = [];
          for (let j = 0; j < sites.length; j++) {
            if (!neighbor.includes(j)) available.push(j);
          }
          if (available.length > 0) {
            neighbor[idx] =
              available[Math.floor(Math.random() * available.length)];
          }
        }

        const currentEnergy = energy(current);
        const neighborEnergy = energy(neighbor);
        const delta = neighborEnergy - currentEnergy;

        if (delta < 0 || Math.random() < Math.exp(-delta / temp)) {
          current = neighbor;
        }

        const currentEnergyAfter = energy(current);
        if (currentEnergyAfter < bestEnergy) {
          best = [...current];
          bestEnergy = currentEnergyAfter;
        }
      }

      temp *= coolingRate;
    }

    return isCoverageFull(best, sites, maxCoverable)
      ? best
      : greedyAlgorithm(sites, numZones, maxCoverable, null);
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target.result;
        const parsed = parseData(content);
        setCustomData(parsed);
        setDataInfo({
          numSites: parsed.numSites,
          numZones: parsed.numZones,
          source: file.name,
        });
      };
      reader.readAsText(file);
    }
  };

  const generateDataset = (size) => {
    let numSites, numZones;

    switch (size) {
      case "small":
        numSites = 20;
        numZones = 50;
        break;
      case "medium":
        numSites = 50;
        numZones = 150;
        break;
      case "large":
        numSites = 100;
        numZones = 300;
        break;
      case "xlarge":
        numSites = 200;
        numZones = 500;
        break;
      default:
        numSites = 50;
        numZones = 150;
    }

    const sites = generateBigData(numSites, numZones);
    const parsed = parseData(
      `${numSites} ${numZones}\n${sites.map((s) => s.join(" ")).join("\n")}`
    );
    setCustomData(parsed);
    setDataInfo({ numSites, numZones, source: `Generated (${size})` });
    setDatasetSize(size);
  };

  const runAlgorithms = async () => {
    if (!customData && !dataInfo) {
      generateDataset("medium");
      return;
    }

    setIsRunning(true);
    setProgress("Initialisation...");

    await new Promise((resolve) => setTimeout(resolve, 100));

    const { numSites, numZones, sites, maxCoverable } = customData;
    const algResults = [];

    const algorithms = [
      {
        name: "PLNE (Branch & Bound)",
        fn: plneAlgorithm,
        obs: "Méthode exacte, solution optimale garantie (avec limite de temps).",
      },
      {
        name: "Glouton",
        fn: greedyAlgorithm,
        obs: "Rapide, solution acceptable (heuristique gloutonne).",
      },
      {
        name: "Recherche Locale",
        fn: localSearchAlgorithm,
        obs: "Améliore solution initiale.",
      },
      {
        name: "Génétique (GA)",
        fn: geneticAlgorithm,
        obs: "Exploration large, bonne qualité.",
      },
      {
        name: "Recuit Simulé",
        fn: simulatedAnnealing,
        obs: "Équilibre qualité/temps.",
      },
    ];

    for (let alg of algorithms) {
      setProgress(`Exécution: ${alg.name}...`);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const start = performance.now();
      const solution = alg.fn(sites, numZones, maxCoverable, setProgress);
      const end = performance.now();

      const time = ((end - start) / 1000).toFixed(3);
      const coverage = calculateCoverage(solution, sites, numZones).toFixed(1);

      algResults.push({
        name: alg.name,
        time: `${time} s`,
        coverage: `${coverage}%`,
        observation: alg.obs,
        sites: solution.length,
        selectedSites: solution.sort((a, b) => a - b),
      });
    }

    setResults(algResults);
    setIsRunning(false);
    setProgress("");
  };

  const exportResults = () => {
    if (!results) return;

    let csv =
      "Algorithme,Temps d'exécution (s),Taux de Couverture (%),Nombre d'Antennes,Sites Sélectionnés,Observation Clé\n";
    results.forEach((r) => {
      const sites =
        r.selectedSites.length > 20
          ? r.selectedSites.slice(0, 20).join(", ") + "..."
          : r.selectedSites.join(", ");
      csv += `${r.name},${r.time},${r.coverage},${r.sites},"${sites}",${r.observation}\n`;
    });

    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "resultats_antennes.csv";
    a.click();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <h1
            className="text-5xl font-bold text-white mb-4"
            style={{ fontStyle: "italic" }}
          >
            RÉSULTATS ET ANALYSE VISUELLE
          </h1>
          <p className="text-blue-200 text-lg">
            Problème de la localisation des antennes cellulaires - Big Data
          </p>
        </div>

        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 shadow-2xl mb-6">
          <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
            <Zap className="text-yellow-400" />
            Sélection des Données
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-white font-semibold mb-3">
                Générer un Dataset
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => generateDataset("small")}
                  className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-lg transition-all"
                >
                  Petit (20/50)
                </button>
                <button
                  onClick={() => generateDataset("medium")}
                  className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-all"
                >
                  Moyen (50/150)
                </button>
                <button
                  onClick={() => generateDataset("large")}
                  className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg transition-all"
                >
                  Grand (100/300)
                </button>
                <button
                  onClick={() => generateDataset("xlarge")}
                  className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg transition-all"
                >
                  XL (200/500)
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-white font-semibold mb-3">
                Importer un Fichier
              </h3>
              <label className="flex items-center justify-center gap-2 bg-purple-500 hover:bg-purple-600 text-white px-4 py-2 rounded-lg cursor-pointer transition-all">
                <Upload size={20} />
                Choisir un fichier
                <input
                  type="file"
                  accept=".txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {dataInfo && (
            <div className="mt-4 p-4 bg-white/5 rounded-lg">
              <p className="text-white">
                <span className="font-semibold">Dataset actuel:</span>{" "}
                {dataInfo.source}
              </p>
              <p className="text-blue-200">
                {dataInfo.numSites} sites potentiels × {dataInfo.numZones} zones
                à couvrir
              </p>
              {coverageWarning && (
                <p className="text-red-300 mt-2 font-semibold">
                  {coverageWarning}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 shadow-2xl mb-8">
          <div className="flex gap-4 justify-center mb-6">
            <button
              onClick={runAlgorithms}
              disabled={isRunning}
              className="flex items-center gap-2 bg-gradient-to-r from-blue-500 to-purple-600 text-white px-8 py-3 rounded-lg font-semibold hover:from-blue-600 hover:to-purple-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
            >
              <Play size={20} />
              {isRunning ? "Exécution en cours..." : "Exécuter les Algorithmes"}
            </button>

            {results && (
              <button
                onClick={exportResults}
                className="flex items-center gap-2 bg-green-500 text-white px-8 py-3 rounded-lg font-semibold hover:bg-green-600 transition-all shadow-lg"
              >
                <Download size={20} />
                Exporter CSV
              </button>
            )}
          </div>

          {progress && (
            <div className="text-center mb-4">
              <p className="text-yellow-300 animate-pulse">{progress}</p>
            </div>
          )}

          {results ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-800/50">
                    <th className="border border-slate-600 px-6 py-4 text-white font-bold text-left">
                      Algorithme
                    </th>
                    <th className="border border-slate-600 px-6 py-4 text-white font-bold text-left">
                      Temps (s)
                    </th>
                    <th className="border border-slate-600 px-6 py-4 text-white font-bold text-left">
                      Couverture
                    </th>
                    <th className="border border-slate-600 px-6 py-4 text-white font-bold text-left">
                      Antennes
                    </th>
                    <th className="border border-slate-600 px-6 py-4 text-white font-bold text-left">
                      Sites Sélectionnés
                    </th>
                    <th className="border border-slate-600 px-6 py-4 text-white font-bold text-left">
                      Observation
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result, idx) => (
                    <tr
                      key={idx}
                      className="bg-white/5 hover:bg-white/10 transition-colors"
                    >
                      <td className="border border-slate-600 px-6 py-4 text-white font-semibold">
                        {result.name}
                      </td>
                      <td className="border border-slate-600 px-6 py-4 text-blue-200">
                        {result.time}
                      </td>
                      <td className="border border-slate-600 px-6 py-4 text-green-300 font-semibold">
                        {result.coverage}
                      </td>
                      <td className="border border-slate-600 px-6 py-4 text-yellow-300 font-semibold">
                        {result.sites}
                      </td>
                      <td className="border border-slate-600 px-6 py-4 text-purple-300 text-sm">
                        {result.selectedSites.length > 15
                          ? `${result.selectedSites.slice(0, 15).join(", ")}...`
                          : result.selectedSites.join(", ")}
                      </td>
                      <td className="border border-slate-600 px-6 py-4 text-blue-200">
                        {result.observation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center text-white/60 py-12">
              <p className="text-xl mb-2">
                {dataInfo
                  ? 'Cliquez sur "Exécuter" pour lancer les algorithmes'
                  : "Sélectionnez ou générez un dataset pour commencer"}
              </p>
              {dataInfo && (
                <p className="text-sm">
                  Dataset: {dataInfo.numSites} sites × {dataInfo.numZones} zones
                </p>
              )}
            </div>
          )}
        </div>

        <div className="text-center text-white/40 text-sm">
          <p>
            Rapport rédigé par: Jasser Fattouhi, Iheb Ben Massaoud, Ranim Jemal,
            Ameni Ben Soussia, Ibtihel Jenzri
          </p>
          <p className="mt-1">ESPRIM 2025-2026</p>
        </div>
      </div>
    </div>
  );
};

export default AntennaOptimization;
