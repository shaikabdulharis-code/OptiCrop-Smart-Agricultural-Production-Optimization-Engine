// OptiCrop - Smart Agricultural Production Optimization Engine
// Core Logic & Data Visualization

document.addEventListener('DOMContentLoaded', () => {
  // Global App State
  const state = {
    activeTab: 'recommend',
    dataset: [], // Raw CSV parsed data
    charts: {
      recommendRadar: null,
      researchScatter: null,
      researchBar: null
    },
    cropEmojis: {
      rice: '🌾', maize: '🌽', chickpea: '🧆', kidneybeans: '🫘', pigeonpeas: '🌱',
      mothbeans: '🌿', mungbean: '🟢', blackgram: '⚫', lentil: '🍛', pomegranate: '🍎',
      banana: '🍌', mango: '🥭', grapes: '🍇', watermelon: '🍉', muskmelon: '🍈',
      apple: '🍏', orange: '🍊', papaya: '🥭', coconut: '🥥', cotton: '☁️',
      jute: '🎋', coffee: '☕'
    }
  };

  // Initialize Application
  initNav();
  initRecommendTab();
  initSuitabilityTab();
  initResearchTab();
  initDatasetExplorer();
  loadRawDataset();

  // ==========================================
  // Navigation & Routing
  // ==========================================
  function initNav() {
    const navLinks = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('.view-section');

    navLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const targetTab = link.dataset.tab;
        
        // Update active class on nav links
        navLinks.forEach(nl => nl.classList.remove('active'));
        link.classList.add('active');

        // Show/hide sections
        sections.forEach(sec => {
          if (sec.id === `${targetTab}-section`) {
            sec.classList.remove('hidden');
          } else {
            sec.classList.add('hidden');
          }
        });

        state.activeTab = targetTab;
        
        // Trigger chart redraws if necessary when tab becomes visible
        if (targetTab === 'research') {
          setTimeout(() => {
            if (state.charts.researchScatter) state.charts.researchScatter.resize();
            if (state.charts.researchBar) state.charts.researchBar.resize();
          }, 50);
        }
      });
    });
  }

  // Helper to load raw CSV dataset
  function loadRawDataset() {
    Papa.parse('data/crop_recommendation.csv', {
      download: true,
      header: true,
      dynamicTyping: true,
      complete: function(results) {
        state.dataset = results.data.filter(row => row.label);
        console.log(`Parsed ${state.dataset.length} rows of dataset.`);
        
        // Trigger dependent components
        populateDatasetTable(state.dataset);
        initResearchCharts();
        calculateCorrelationMatrix();
      },
      error: function(err) {
        console.error("Error loading CSV, falling back to mock dataset.", err);
      }
    });
  }

  // ==========================================
  // SCENARIO 1: Smart Crop Recommendation
  // ==========================================
  function initRecommendTab() {
    const form = document.getElementById('recommend-form');
    const presets = document.querySelectorAll('#recommend-section .preset-btn');
    
    // Sync slider and number inputs
    const inputs = ['rec-n', 'rec-p', 'rec-k', 'rec-temp', 'rec-hum', 'rec-ph', 'rec-rain'];
    inputs.forEach(id => {
      const slider = document.getElementById(id);
      const number = document.getElementById(`${id}-num`);
      
      slider.addEventListener('input', () => {
        number.value = slider.value;
      });
      number.addEventListener('input', () => {
        let val = parseFloat(number.value);
        const min = parseFloat(slider.min);
        const max = parseFloat(slider.max);
        if (isNaN(val)) val = min;
        if (val < min) val = min;
        if (val > max) val = max;
        slider.value = val;
        number.value = val;
      });
    });

    // Preset click handler
    presets.forEach(btn => {
      btn.addEventListener('click', () => {
        presets.forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        
        const values = JSON.parse(btn.dataset.values);
        Object.keys(values).forEach(key => {
          const slider = document.getElementById(`rec-${key}`);
          const number = document.getElementById(`rec-${key}-num`);
          if (slider && number) {
            slider.value = values[key];
            number.value = values[key];
          }
        });
      });
    });

    // Form submit
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const input = {
        N: parseFloat(document.getElementById('rec-n').value),
        P: parseFloat(document.getElementById('rec-p').value),
        K: parseFloat(document.getElementById('rec-k').value),
        temperature: parseFloat(document.getElementById('rec-temp').value),
        humidity: parseFloat(document.getElementById('rec-hum').value),
        ph: parseFloat(document.getElementById('rec-ph').value),
        rainfall: parseFloat(document.getElementById('rec-rain').value)
      };

      const recommendations = getRecommendations(input);
      displayRecommendations(recommendations, input);
    });
  }

  // Model logic for crop recommendation using standard score distance
  function getRecommendations(input) {
    const results = [];
    const keys = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'];

    Object.keys(CROP_STATS).forEach(cropKey => {
      const cropStats = CROP_STATS[cropKey];
      const featureScores = [];

      keys.forEach(key => {
        const stats = cropStats[key];
        const val = input[key];

        // Z-score: Standard distance from crop mean
        const z = (val - stats.mean) / stats.std;
        
        // Convert Z-score to a probability value [0, 1] using Gaussian function
        let suitability = Math.exp(-0.5 * z * z);

        // Apply strict penalty if outside absolute bounds of dataset
        if (val < stats.min) {
          const diff = stats.min - val;
          const range = stats.mean - stats.min;
          const penalty = Math.max(0, 1 - (diff / (range || 1)));
          suitability *= penalty;
        } else if (val > stats.max) {
          const diff = val - stats.max;
          const range = stats.max - stats.mean;
          const penalty = Math.max(0, 1 - (diff / (range || 1)));
          suitability *= penalty;
        }

        featureScores.push(suitability);
      });

      // Liebig's Law of the Minimum: minimum suitability strongly limits overall suitability
      const minSuitability = Math.min(...featureScores);
      const meanSuitability = featureScores.reduce((a, b) => a + b, 0) / featureScores.length;
      
      // Combine 30% min score and 70% average score for biological realism
      const combinedScore = (0.3 * minSuitability + 0.7 * meanSuitability) * 100;

      results.push({
        key: cropKey,
        name: cropStats.details.name,
        type: cropStats.details.type,
        season: cropStats.details.season,
        soil: cropStats.details.soil,
        desc: cropStats.details.desc,
        tips: cropStats.details.tips,
        score: Math.round(combinedScore * 10) / 10,
        featureSuitabilities: featureScores
      });
    });

    // Sort descending by suitability score
    return results.sort((a, b) => b.score - a.score);
  }

  function displayRecommendations(recommendations, input) {
    const placeholder = document.getElementById('rec-placeholder');
    const resultsContainer = document.getElementById('rec-results');
    const listContainer = document.getElementById('rec-list');
    
    placeholder.classList.add('hidden');
    resultsContainer.classList.remove('hidden');
    listContainer.innerHTML = '';

    // Take top 3 recommendations
    const top3 = recommendations.slice(0, 3);
    
    top3.forEach((rec, idx) => {
      const emoji = state.cropEmojis[rec.key] || '🌱';
      const card = document.createElement('div');
      card.className = `crop-match-card ${idx === 0 ? 'active-match' : ''}`;
      card.style.cursor = 'pointer';
      
      card.innerHTML = `
        <div class="crop-rank">#${idx + 1}</div>
        <div class="crop-icon-placeholder">${emoji}</div>
        <div class="crop-match-info">
          <div class="crop-match-name">${rec.name}</div>
          <div class="crop-match-tag">${rec.type} • ${rec.season}</div>
        </div>
        <div class="crop-suitability">
          <div class="suitability-pct">${rec.score}%</div>
          <div class="suitability-lbl">Suitability</div>
        </div>
      `;
      
      card.addEventListener('click', () => {
        // Toggle active styling
        document.querySelectorAll('.crop-match-card').forEach(c => c.style.borderColor = 'rgba(255, 255, 255, 0.05)');
        card.style.borderColor = 'var(--accent-primary)';
        
        displayDetailedCropRecommendation(rec, input);
      });

      listContainer.appendChild(card);
    });

    // Set first crop detail initially
    displayDetailedCropRecommendation(top3[0], input);
  }

  function displayDetailedCropRecommendation(crop, input) {
    const detailBox = document.getElementById('rec-crop-detail');
    detailBox.innerHTML = '';

    const emoji = state.cropEmojis[crop.key] || '🌱';
    
    // Generate detail card markup
    detailBox.innerHTML = `
      <div class="crop-card-expanded">
        <div class="expanded-title-row">
          <div>
            <h3 style="font-size: 1.75rem; font-weight: 800; color: #fff; margin-bottom: 0.25rem;">${crop.name}</h3>
            <p style="color: var(--accent-primary); font-weight: 600; font-size: 0.9rem;">
              ${crop.type} Crop • Ideal Soil: ${crop.soil}
            </p>
          </div>
          <span class="crop-emoji-large">${emoji}</span>
        </div>
        
        <p style="font-size: 0.95rem; line-height: 1.6; color: var(--text-muted); margin-bottom: 1.5rem;">
          ${crop.desc}
        </p>

        <h4 style="font-weight: 700; color: #fff; font-size: 1rem; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;">
          📊 Parameter Matching (Target vs Input)
        </h4>
        <div class="chart-container" style="margin-bottom: 1.5rem;">
          <canvas id="rec-radar-canvas"></canvas>
        </div>

        <div class="advice-box">
          <div class="advice-title">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width: 20px; height: 20px;">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 18v-5.25m0 0a3 3 0 0 0-3-3H9.75a3 3 0 0 0-3 3v5.25m3-5.25v5.25m0 0a3 3 0 0 0 3 3h.75a3 3 0 0 0 3-3V12.75" />
            </svg>
            Cultivation Tips & Fertilizer Advice
          </div>
          <p class="advice-content">
            ${crop.tips}
            <br><br>
            <strong>Agricultural Advice:</strong> 
            ${getFertilizerAdvice(input, crop.key)}
          </p>
        </div>
      </div>
    `;

    // Render Radar Chart comparing inputs with crop ideals
    renderRadarChart(input, crop.key);
  }

  function getFertilizerAdvice(input, cropKey) {
    const stats = CROP_STATS[cropKey];
    let advice = [];

    if (input.N < stats.N.mean - stats.N.std) {
      advice.push(`Soil is low in Nitrogen. Apply urea or organic compost.`);
    }
    if (input.P < stats.P.mean - stats.P.std) {
      advice.push(`Phosphorus deficiency detected. Add Single Super Phosphate (SSP) or bone meal.`);
    }
    if (input.K < stats.K.mean - stats.K.std) {
      advice.push(`Potassium is low. Apply Muriate of Potash (MOP) to improve crop strength.`);
    }
    if (input.rainfall < stats.rainfall.min) {
      advice.push(`Rainfall is insufficient. Set up additional drip or sprinkler irrigation.`);
    }
    if (input.ph < stats.ph.min) {
      advice.push(`Soil is acidic. Add agricultural lime to raise soil pH.`);
    } else if (input.ph > stats.ph.max) {
      advice.push(`Soil is alkaline. Add organic manure or gypsum to reduce pH.`);
    }

    return advice.length > 0 ? advice.join(' ') : "Your soil parameters are ideal! No immediate fertilizer adjustments required.";
  }

  function renderRadarChart(input, cropKey) {
    const ctx = document.getElementById('rec-radar-canvas').getContext('2d');
    const cropStats = CROP_STATS[cropKey];
    
    // Normalize values between 0 and 100 based on GLOBAL_LIMITS for visualization
    const normalize = (val, key) => {
      const limits = GLOBAL_LIMITS[key];
      return Math.max(0, Math.min(100, ((val - limits.min) / (limits.max - limits.min)) * 100));
    };

    const labels = ['Nitrogen (N)', 'Phosphorus (P)', 'Potassium (K)', 'Temperature', 'Humidity', 'pH Value', 'Rainfall'];
    const keys = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'];

    const inputDataNormalized = keys.map(key => normalize(input[key], key));
    const idealDataNormalized = keys.map(key => normalize(cropStats[key].mean, key));

    if (state.charts.recommendRadar) {
      state.charts.recommendRadar.destroy();
    }

    state.charts.recommendRadar = new Chart(ctx, {
      type: 'radar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Your Soil Profile',
            data: inputDataNormalized,
            backgroundColor: 'rgba(99, 102, 241, 0.25)',
            borderColor: '#6366f1',
            pointBackgroundColor: '#6366f1',
            borderWidth: 2
          },
          {
            label: `Ideal ${cropStats.details.name} Profile`,
            data: idealDataNormalized,
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            borderColor: '#10b981',
            pointBackgroundColor: '#10b981',
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            angleLines: { color: 'rgba(255, 255, 255, 0.1)' },
            grid: { color: 'rgba(255, 255, 255, 0.1)' },
            pointLabels: { color: '#9ca3af', font: { family: 'Outfit', size: 11 } },
            ticks: { display: false },
            suggestedMin: 0,
            suggestedMax: 100
          }
        },
        plugins: {
          legend: {
            labels: { color: '#f3f4f6', font: { family: 'Outfit', size: 12 } }
          }
        }
      }
    });
  }

  // ==========================================
  // SCENARIO 2: Crop Suitability & Environmental Assessment
  // ==========================================
  function initSuitabilityTab() {
    const select = document.getElementById('assess-crop-select');
    const form = document.getElementById('assess-form');

    // Populate crop select dropdown
    Object.keys(CROP_STATS).sort().forEach(key => {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = CROP_STATS[key].details.name;
      select.appendChild(option);
    });

    // Sync slider and number inputs for Suitability tab
    const inputs = ['assess-n', 'assess-p', 'assess-k', 'assess-temp', 'assess-hum', 'assess-ph', 'assess-rain'];
    inputs.forEach(id => {
      const slider = document.getElementById(id);
      const number = document.getElementById(`${id}-num`);
      
      slider.addEventListener('input', () => {
        number.value = slider.value;
      });
      number.addEventListener('input', () => {
        let val = parseFloat(number.value);
        const min = parseFloat(slider.min);
        const max = parseFloat(slider.max);
        if (isNaN(val)) val = min;
        if (val < min) val = min;
        if (val > max) val = max;
        slider.value = val;
        number.value = val;
      });
    });

    // Preset handler for Suitability tab
    const presets = document.querySelectorAll('#assess-section .preset-btn');
    presets.forEach(btn => {
      btn.addEventListener('click', () => {
        presets.forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        
        const values = JSON.parse(btn.dataset.values);
        Object.keys(values).forEach(key => {
          const slider = document.getElementById(`assess-${key}`);
          const number = document.getElementById(`assess-${key}-num`);
          if (slider && number) {
            slider.value = values[key];
            number.value = values[key];
          }
        });
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const cropKey = select.value;
      if (!cropKey) return;

      const input = {
        N: parseFloat(document.getElementById('assess-n').value),
        P: parseFloat(document.getElementById('assess-p').value),
        K: parseFloat(document.getElementById('assess-k').value),
        temperature: parseFloat(document.getElementById('assess-temp').value),
        humidity: parseFloat(document.getElementById('assess-hum').value),
        ph: parseFloat(document.getElementById('assess-ph').value),
        rainfall: parseFloat(document.getElementById('assess-rain').value)
      };

      evaluateSuitability(cropKey, input);
    });
  }

  function evaluateSuitability(cropKey, input) {
    const placeholder = document.getElementById('assess-placeholder');
    const resultsContainer = document.getElementById('assess-results');
    
    placeholder.classList.add('hidden');
    resultsContainer.classList.remove('hidden');

    const stats = CROP_STATS[cropKey];
    const details = stats.details;
    const emoji = state.cropEmojis[cropKey] || '🌱';
    
    // Run recommendation engine for this single crop to extract suitability percentage
    const recs = getRecommendations(input);
    const cropMatch = recs.find(r => r.key === cropKey);
    const score = cropMatch.score;

    // Build crop header info
    document.getElementById('assess-crop-name').innerHTML = `
      <div style="font-size: 2.5rem; margin-right: 1rem;">${emoji}</div>
      <div>
        <h3 style="font-size: 1.8rem; font-weight: 800; color: #fff; margin-bottom: 0.15rem;">${details.name} Compatibility Assessment</h3>
        <p style="color: var(--accent-primary); font-weight: 600; font-size: 0.9rem;">
          ${details.type} Crop • Soil Type: ${details.soil} • Season: ${details.season}
        </p>
      </div>
    `;

    // Display overall score ring
    const scoreValue = document.getElementById('assess-score-value');
    scoreValue.textContent = `${score}%`;
    
    const scoreLabel = document.getElementById('assess-score-label');
    if (score >= 80) {
      scoreValue.style.color = 'var(--success)';
      scoreLabel.textContent = 'Excellent Match';
      scoreLabel.style.color = 'var(--success)';
    } else if (score >= 50) {
      scoreValue.style.color = 'var(--warning)';
      scoreLabel.textContent = 'Marginal/Tolerable';
      scoreLabel.style.color = 'var(--warning)';
    } else {
      scoreValue.style.color = 'var(--danger)';
      scoreLabel.textContent = 'Unsuitable/Risk';
      scoreLabel.style.color = 'var(--danger)';
    }

    // Parameters detailed analysis
    const list = document.getElementById('assess-param-list');
    list.innerHTML = '';

    const paramLabels = {
      N: { title: 'Nitrogen (N)', unit: 'mg/kg' },
      P: { title: 'Phosphorus (P)', unit: 'mg/kg' },
      K: { title: 'Potassium (K)', unit: 'mg/kg' },
      temperature: { title: 'Temperature', unit: '°C' },
      humidity: { title: 'Humidity', unit: '%' },
      ph: { title: 'Soil pH', unit: '' },
      rainfall: { title: 'Rainfall', unit: 'mm' }
    };

    const actionableAdvice = [];

    Object.keys(paramLabels).forEach(key => {
      const val = input[key];
      const cropLimit = stats[key];
      const labelData = paramLabels[key];
      
      let statusClass = 'optimal';
      let statusText = 'Optimal';
      
      // Determine parameter state based on standard deviation and absolute boundaries
      if (val < cropLimit.min || val > cropLimit.max) {
        statusClass = 'danger';
        statusText = val < cropLimit.min ? 'Deficient' : 'Excessive';
      } else if (val < cropLimit.mean - cropLimit.std || val > cropLimit.mean + cropLimit.std) {
        statusClass = 'warning';
        statusText = val < cropLimit.mean ? 'Low' : 'High';
      }

      // Generate advice comments
      if (statusClass === 'danger' || statusClass === 'warning') {
        if (key === 'N') {
          if (val < cropLimit.mean - cropLimit.std) {
            actionableAdvice.push(`<strong>Nitrogen (N) Supplement Needed:</strong> Add nitrogen-rich fertilizers such as Urea, Ammonium Sulfate, or well-rotted organic manure (increase by approx. ${Math.round(cropLimit.mean - val)} mg/kg).`);
          } else {
            actionableAdvice.push(`<strong>Excessive Nitrogen (N):</strong> Current N is high. Avoid nitrogenous fertilizers which could trigger excess vegetative growth and attract pests.`);
          }
        }
        if (key === 'P') {
          if (val < cropLimit.mean - cropLimit.std) {
            actionableAdvice.push(`<strong>Phosphorus (P) Supplement Needed:</strong> Apply Diammonium Phosphate (DAP) or Rock Phosphate to stimulate root development (increase by approx. ${Math.round(cropLimit.mean - val)} mg/kg).`);
          } else {
            actionableAdvice.push(`<strong>Excessive Phosphorus (P):</strong> Current P is high. Avoid phosphorus fertilizers to prevent zinc and iron absorption blockages in the crop roots.`);
          }
        }
        if (key === 'K') {
          if (val < cropLimit.mean - cropLimit.std) {
            actionableAdvice.push(`<strong>Potassium (K) Supplement Needed:</strong> Apply Muriate of Potash (MOP) or Sulfate of Potash to improve water retention and disease resistance (increase by approx. ${Math.round(cropLimit.mean - val)} mg/kg).`);
          } else {
            actionableAdvice.push(`<strong>Excessive Potassium (K):</strong> Current K is high. No further potassium application is required; excess K could impede magnesium absorption.`);
          }
        }
        if (key === 'rainfall') {
          if (val < cropLimit.min) {
            actionableAdvice.push(`<strong>Water Deficit (Critical):</strong> Current rainfall (${val}mm) is far below the minimum requirement of ${Math.round(cropLimit.min)}mm. Supplemental irrigation of at least ${Math.round(cropLimit.min - val)}mm is mandatory for crop survival.`);
          } else if (val < cropLimit.mean - cropLimit.std) {
            actionableAdvice.push(`<strong>Low Moisture:</strong> Supplemental sprinkler or drip irrigation is recommended to optimize yields.`);
          } else if (val > cropLimit.max) {
            actionableAdvice.push(`<strong>Flooding Risk:</strong> Rainfall (${val}mm) exceeds the maximum tolerance of ${Math.round(cropLimit.max)}mm. Ensure deep drainage trenches and active field runoff channels to prevent waterlogging and root rot.`);
          }
        }
        if (key === 'ph') {
          if (val < cropLimit.min) {
            actionableAdvice.push(`<strong>Severe Acid Soil:</strong> Soil pH (${val}) is below crop limit. Apply agricultural lime (calcium carbonate) or dolomite to raise soil pH into the tolerable range of ${cropLimit.min} - ${cropLimit.max}.`);
          } else if (val > cropLimit.max) {
            actionableAdvice.push(`<strong>Severe Alkaline Soil:</strong> Soil pH (${val}) is too high. Apply elemental sulfur or organic composts to lower pH to the ideal range.`);
          }
        }
        if (key === 'temperature') {
          if (val < cropLimit.min) {
            actionableAdvice.push(`<strong>Cold Stress:</strong> Temperature is lower than crop minimum. Shading covers, mulching, or greenhouse environments are advised.`);
          } else if (val > cropLimit.max) {
            actionableAdvice.push(`<strong>Heat Stress:</strong> Temperature exceeds crop threshold. Provide overhead sprinkler misting or select shade-grown options.`);
          }
        }
      }

      const item = document.createElement('div');
      item.className = 'param-check-item';
      item.innerHTML = `
        <div>
          <div class="param-name" style="color: #fff;">${labelData.title}</div>
          <div style="font-size: 0.8rem; color: var(--text-muted);">
            Crop Needs: ${Math.round(cropLimit.min)}-${Math.round(cropLimit.max)} ${labelData.unit} (Ideal: ${Math.round(cropLimit.mean)})
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 1rem;">
          <div class="param-value">${val} ${labelData.unit}</div>
          <span class="param-status ${statusClass}">${statusText}</span>
        </div>
      `;
      list.appendChild(item);
    });

    // Set advice content
    const adviceBox = document.getElementById('assess-advice-box');
    const adviceList = document.getElementById('assess-advice-list');
    
    adviceList.innerHTML = '';
    if (actionableAdvice.length > 0) {
      actionableAdvice.forEach(adv => {
        const li = document.createElement('li');
        li.innerHTML = adv;
        adviceList.appendChild(li);
      });
      adviceBox.classList.remove('hidden');
    } else {
      const li = document.createElement('li');
      li.textContent = "Excellent soil and climate profile! No major corrective actions are needed for this crop.";
      adviceList.appendChild(li);
      adviceBox.classList.remove('hidden');
    }
  }

  // ==========================================
  // SCENARIO 3: Agricultural Research & Policy
  // ==========================================
  function initResearchTab() {
    const xSelect = document.getElementById('research-x');
    const ySelect = document.getElementById('research-y');
    const bSelect = document.getElementById('research-bar-param');
    const policyForm = document.getElementById('policy-form');

    const params = [
      { val: 'N', label: 'Nitrogen (N)' },
      { val: 'P', label: 'Phosphorus (P)' },
      { val: 'K', label: 'Potassium (K)' },
      { val: 'temperature', label: 'Temperature' },
      { val: 'humidity', label: 'Humidity' },
      { val: 'ph', label: 'Soil pH' },
      { val: 'rainfall', label: 'Rainfall' }
    ];

    // Populate dropdowns
    params.forEach(p => {
      const optX = document.createElement('option');
      optX.value = p.val;
      optX.textContent = p.label;
      xSelect.appendChild(optX);

      const optY = document.createElement('option');
      optY.value = p.val;
      optY.textContent = p.label;
      ySelect.appendChild(optY);

      const optB = document.createElement('option');
      optB.value = p.val;
      optB.textContent = p.label;
      bSelect.appendChild(optB);
    });

    // Set defaults
    xSelect.value = 'rainfall';
    ySelect.value = 'temperature';
    bSelect.value = 'rainfall';

    // Chart redraw events
    xSelect.addEventListener('change', updateScatterPlot);
    ySelect.addEventListener('change', updateScatterPlot);
    bSelect.addEventListener('change', updateBarChart);

    // Sync sliders for regional policy brief input
    const policyInputs = ['pol-n', 'pol-p', 'pol-k', 'pol-temp', 'pol-hum', 'pol-ph', 'pol-rain'];
    policyInputs.forEach(id => {
      const slider = document.getElementById(id);
      const number = document.getElementById(`${id}-num`);
      
      slider.addEventListener('input', () => {
        number.value = slider.value;
      });
      number.addEventListener('input', () => {
        let val = parseFloat(number.value);
        const min = parseFloat(slider.min);
        const max = parseFloat(slider.max);
        if (isNaN(val)) val = min;
        if (val < min) val = min;
        if (val > max) val = max;
        slider.value = val;
        number.value = val;
      });
    });

    // Presets for Policy tab
    const presets = document.querySelectorAll('#research-section .preset-btn');
    presets.forEach(btn => {
      btn.addEventListener('click', () => {
        presets.forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        
        const values = JSON.parse(btn.dataset.values);
        Object.keys(values).forEach(key => {
          const slider = document.getElementById(`pol-${key}`);
          const number = document.getElementById(`pol-${key}-num`);
          if (slider && number) {
            slider.value = values[key];
            number.value = values[key];
          }
        });
      });
    });

    // Policy Form submit
    policyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const regionInput = {
        N: parseFloat(document.getElementById('pol-n').value),
        P: parseFloat(document.getElementById('pol-p').value),
        K: parseFloat(document.getElementById('pol-k').value),
        temperature: parseFloat(document.getElementById('pol-temp').value),
        humidity: parseFloat(document.getElementById('pol-hum').value),
        ph: parseFloat(document.getElementById('pol-ph').value),
        rainfall: parseFloat(document.getElementById('pol-rain').value)
      };

      generatePolicyBrief(regionInput);
    });
  }

  function initResearchCharts() {
    updateScatterPlot();
    updateBarChart();
  }

  function updateScatterPlot() {
    const xKey = document.getElementById('research-x').value;
    const yKey = document.getElementById('research-y').value;
    const ctx = document.getElementById('research-scatter-canvas').getContext('2d');

    if (!state.dataset || state.dataset.length === 0) return;

    // Group dataset by crop label to give each crop type a different color
    const crops = [...new Set(state.dataset.map(row => row.label))].sort();
    
    // Curated high contrast colors for 22 crops
    const colorPalette = [
      '#10b981', '#3b82f6', '#6366f1', '#ec4899', '#f59e0b', '#ef4444', '#14b8a6', '#8b5cf6',
      '#a855f7', '#d946ef', '#06b6d4', '#22c55e', '#84cc16', '#eab308', '#f97316', '#64748b',
      '#f43f5e', '#10b981', '#6366f1', '#f59e0b', '#ef4444', '#8b5cf6'
    ];

    const datasets = crops.map((crop, idx) => {
      const cropData = state.dataset
        .filter(row => row.label === crop)
        .map(row => ({
          x: row[xKey],
          y: row[yKey]
        }));
      
      const displayName = CROP_STATS[crop] ? CROP_STATS[crop].details.name : crop;

      return {
        label: displayName,
        data: cropData,
        backgroundColor: colorPalette[idx % colorPalette.length],
        pointRadius: 4,
        pointHoverRadius: 6
      };
    });

    if (state.charts.researchScatter) {
      state.charts.researchScatter.destroy();
    }

    state.charts.researchScatter = new Chart(ctx, {
      type: 'scatter',
      data: {
        datasets: datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#9ca3af', font: { family: 'Outfit' } },
            title: {
              display: true,
              text: document.getElementById('research-x').options[document.getElementById('research-x').selectedIndex].text,
              color: '#fff',
              font: { family: 'Outfit', size: 14, weight: 'bold' }
            }
          },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#9ca3af', font: { family: 'Outfit' } },
            title: {
              display: true,
              text: document.getElementById('research-y').options[document.getElementById('research-y').selectedIndex].text,
              color: '#fff',
              font: { family: 'Outfit', size: 14, weight: 'bold' }
            }
          }
        },
        plugins: {
          legend: {
            display: true,
            position: 'right',
            labels: {
              color: '#f3f4f6',
              boxWidth: 8,
              font: { family: 'Outfit', size: 9 },
              padding: 6
            }
          },
          tooltip: {
            callbacks: {
              label: function(context) {
                return `${context.dataset.label}: (${context.parsed.x}, ${context.parsed.y})`;
              }
            }
          }
        }
      }
    });
  }

  function updateBarChart() {
    const paramKey = document.getElementById('research-bar-param').value;
    const ctx = document.getElementById('research-bar-canvas').getContext('2d');

    // Extract means from CROP_STATS
    const data = Object.keys(CROP_STATS).map(key => {
      return {
        name: CROP_STATS[key].details.name,
        value: CROP_STATS[key][paramKey].mean
      };
    });

    // Sort descending
    data.sort((a, b) => b.value - a.value);

    const labels = data.map(d => d.name);
    const values = data.map(d => Math.round(d.value * 100) / 100);

    if (state.charts.researchBar) {
      state.charts.researchBar.destroy();
    }

    state.charts.researchBar = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: `Average ${document.getElementById('research-bar-param').options[document.getElementById('research-bar-param').selectedIndex].text}`,
          data: values,
          backgroundColor: 'rgba(16, 185, 129, 0.65)',
          borderColor: '#10b981',
          borderWidth: 1,
          hoverBackgroundColor: 'rgba(16, 185, 129, 0.85)'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { display: false },
            ticks: { 
              color: '#9ca3af', 
              font: { family: 'Outfit', size: 9 },
              maxRotation: 45,
              minRotation: 45
            }
          },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#9ca3af', font: { family: 'Outfit' } }
          }
        },
        plugins: {
          legend: { display: false }
        }
      }
    });
  }

  // Pre-calculate Pearson correlation coefficient matrix for numerical features
  function calculateCorrelationMatrix() {
    if (!state.dataset || state.dataset.length === 0) return;

    const keys = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'];
    const n = state.dataset.length;

    // Helper: calculate correlation between two lists
    const pearsonCorr = (x, y) => {
      let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
      for (let i = 0; i < n; i++) {
        sumX += x[i];
        sumY += y[i];
        sumXY += x[i] * y[i];
        sumX2 += x[i] * x[i];
        sumY2 += y[i] * y[i];
      }
      const num = n * sumXY - sumX * sumY;
      const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
      return den === 0 ? 0 : num / den;
    };

    const container = document.getElementById('correlation-matrix-container');
    container.innerHTML = '';

    // Create table
    const table = document.createElement('table');
    table.style.border = 'none';

    // Header row
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    headerRow.appendChild(document.createElement('th')); // empty corner
    keys.forEach(k => {
      const th = document.createElement('th');
      th.textContent = k;
      th.style.textAlign = 'center';
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Body rows
    const tbody = document.createElement('tbody');
    keys.forEach(rowKey => {
      const tr = document.createElement('tr');
      const tdLabel = document.createElement('td');
      tdLabel.textContent = rowKey;
      tdLabel.style.fontWeight = 'bold';
      tr.appendChild(tdLabel);

      const rowValues = state.dataset.map(r => r[rowKey]);

      keys.forEach(colKey => {
        const colValues = state.dataset.map(r => r[colKey]);
        const corr = pearsonCorr(rowValues, colValues);
        const tdVal = document.createElement('td');
        tdVal.textContent = corr.toFixed(2);
        tdVal.style.textAlign = 'center';
        
        // Heatmap background color based on strength and sign of correlation
        let color = 'rgba(255,255,255,0.02)';
        if (corr > 0.1) {
          color = `rgba(16, 185, 129, ${corr * 0.7})`; // Green for positive correlation
        } else if (corr < -0.1) {
          color = `rgba(239, 68, 68, ${Math.abs(corr) * 0.7})`; // Red for negative correlation
        }
        
        tdVal.style.backgroundColor = color;
        tdVal.style.color = Math.abs(corr) > 0.4 ? '#fff' : 'var(--text-main)';
        tr.appendChild(tdVal);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function generatePolicyBrief(input) {
    const placeholder = document.getElementById('policy-placeholder');
    const reportContainer = document.getElementById('policy-report');
    
    placeholder.classList.add('hidden');
    reportContainer.classList.remove('hidden');

    // Run inputs through recommendations
    const recs = getRecommendations(input);
    const topRecommended = recs[0];

    // Determine environmental constraints
    let constraints = [];
    if (input.rainfall < 70) constraints.push("Drought-Prone (Water Deficient)");
    if (input.rainfall > 180) constraints.push("Wet Flood-Prone");
    if (input.ph < 5.5) constraints.push("High Acid Soil");
    if (input.ph > 7.5) constraints.push("Alkaline Soil");
    if (input.temperature > 32) constraints.push("Semi-Arid Heat Stress");

    let constraintText = constraints.length > 0 ? constraints.join(', ') : "Moderate Balanced Climate";

    // 1. Executive Summary
    document.getElementById('policy-exec-summary').innerHTML = `
      Based on the regional soil profile, the area is characterized by <strong>${constraintText}</strong> conditions. 
      The smart recommendation engine indicates that the region has maximum compatibility for <strong>${topRecommended.name}</strong> 
      (Suitability: ${topRecommended.score}%). Developing standard crop cultivation policies around these findings will optimize local agricultural yield and seed resource distribution.
    `;

    // 2. Crop Suitability ranking
    const rankingEl = document.getElementById('policy-crop-ranking');
    rankingEl.innerHTML = '';
    recs.slice(0, 4).forEach((r, idx) => {
      const pill = document.createElement('span');
      pill.className = 'policy-pill';
      pill.style.marginRight = '0.5rem';
      pill.innerHTML = `<strong>#${idx+1}</strong> ${r.name} (${r.score}%)`;
      rankingEl.appendChild(pill);
    });

    // 3. Agronomic Strategy & Policy Proposals
    let strategy = [];
    let governance = [];

    // Water Management policy
    if (input.rainfall < 80) {
      strategy.push(`<strong>Water-Saving Systems:</strong> Water tables are low. Transition local subsidies toward drip irrigation and micro-sprinkler installations for water-thrifty recommended crops like <strong>${recs.find(r => r.key === 'chickpea' || r.key === 'mothbeans' || r.key === 'mungbean' || r.key === 'lentil').name}</strong> instead of high-water crops like Rice.`);
      governance.push(`Establish regional rain-water harvesting mandates and drip-irrigation equipment credit schemes for smallholder farmers.`);
    } else if (input.rainfall > 180) {
      strategy.push(`<strong>Flood-Resilient Infrastructure:</strong> Heavy rainfall profile. Prioritize water-loving crops like <strong>Rice</strong> or <strong>Jute</strong>. Implement raised-bed cultivation methods to protect root zones from standing water.`);
      governance.push(`Fund state-sponsored drainage maintenance and promote flood-insurance packages tailored for cereals and fibers.`);
    } else {
      strategy.push(`<strong>Standard Irrigation:</strong> Maintain seasonal rotation planning to optimize groundwater extraction schedules.`);
      governance.push(`Distribute community ground-moisture sensor arrays to prevent over-irrigation.`);
    }

    // Nutrient / Fertilizer policy
    let lowNutrients = [];
    if (input.N < 40) lowNutrients.push('Nitrogen (N)');
    if (input.P < 40) lowNutrients.push('Phosphorus (P)');
    if (input.K < 40) lowNutrients.push('Potassium (K)');

    if (lowNutrients.length > 0) {
      strategy.push(`<strong>Targeted Soil Restoration:</strong> Soil shows depletion in <strong>${lowNutrients.join(', ')}</strong>. Formulate specialized custom compound NPK fertilizers matching the needs of the recommended crops.`);
      governance.push(`Introduce fertilizer subsidy vouchers specifically targeted at potassium/phosphate recovery based on regional deficiency records.`);
    }

    // Crop Rotation policy
    const pulseCrops = recs.filter(r => r.type === 'Pulses').slice(0, 2);
    if (pulseCrops.length > 0) {
      strategy.push(`<strong>Soil Renourishment Cycles:</strong> Integrate nitrogen-fixing pulses (specifically <strong>${pulseCrops[0].name}</strong> or <strong>${pulseCrops[1].name}</strong>) into the annual crop cycle. This natural process replenishes soil nitrogen, reducing chemical dependency by up to 35%.`);
      governance.push(`Conduct regional farming training workshops promoting Cereal-Legume intercropping techniques.`);
    }

    // Render policies
    const stratList = document.getElementById('policy-strategy-list');
    stratList.innerHTML = '';
    strategy.forEach(s => {
      const li = document.createElement('li');
      li.innerHTML = s;
      stratList.appendChild(li);
    });

    const govList = document.getElementById('policy-gov-list');
    govList.innerHTML = '';
    governance.forEach(g => {
      const li = document.createElement('li');
      li.innerHTML = g;
      govList.appendChild(li);
    });
  }

  // ==========================================
  // BONUS TAB: Dataset Explorer
  // ==========================================
  function initDatasetExplorer() {
    const search = document.getElementById('table-search');
    search.addEventListener('input', () => {
      if (state.dataset.length === 0) return;
      const query = search.value.toLowerCase().trim();
      
      const filtered = state.dataset.filter(row => {
        return (
          row.label.toLowerCase().includes(query) ||
          row.N.toString().includes(query) ||
          row.P.toString().includes(query) ||
          row.K.toString().includes(query) ||
          row.temperature.toFixed(1).toString().includes(query) ||
          row.humidity.toFixed(1).toString().includes(query) ||
          row.ph.toFixed(1).toString().includes(query) ||
          row.rainfall.toFixed(1).toString().includes(query)
        );
      });

      populateDatasetTable(filtered);
    });
  }

  function populateDatasetTable(rows) {
    const tbody = document.getElementById('table-body');
    const countEl = document.getElementById('table-count');
    
    tbody.innerHTML = '';
    countEl.textContent = `Showing ${rows.length} of ${state.dataset.length} records`;

    // Paginate or limit to first 100 rows for DOM performance
    const displayRows = rows.slice(0, 100);

    displayRows.forEach(row => {
      const tr = document.createElement('tr');
      const cropDisplayName = CROP_STATS[row.label.toLowerCase()] ? CROP_STATS[row.label.toLowerCase()].details.name : row.label;
      const emoji = state.cropEmojis[row.label.toLowerCase()] || '🌱';
      
      tr.innerHTML = `
        <td style="font-weight:600; color:#fff;">${emoji} ${cropDisplayName}</td>
        <td>${row.N}</td>
        <td>${row.P}</td>
        <td>${row.K}</td>
        <td>${row.temperature.toFixed(2)}</td>
        <td>${row.humidity.toFixed(2)}</td>
        <td>${row.ph.toFixed(2)}</td>
        <td>${row.rainfall.toFixed(2)}</td>
      `;
      tbody.appendChild(tr);
    });

    if (rows.length > 100) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td colspan="8" style="text-align: center; color: var(--text-muted); font-style: italic; padding: 1rem;">
          Displaying first 100 rows. Use search filters to narrow down results.
        </td>
      `;
      tbody.appendChild(tr);
    } else if (rows.length === 0) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td colspan="8" style="text-align: center; color: var(--text-muted); padding: 2rem;">
          No matching records found.
        </td>
      `;
      tbody.appendChild(tr);
    }
  }
});
