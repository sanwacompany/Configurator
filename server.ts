import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Mock Database
  const models = [
    { modelCode: "UB-M01", modelName: "PRESTIGE Standard 01", basePrice: 16800, description: "入门级定制，不失格调的经典之选。", sortOrder: 1 },
    { modelCode: "UB-M02", modelName: "PRESTIGE Elite 02", basePrice: 24500, description: "更广阔的空间，更高级的材质感。", sortOrder: 2 }
  ];

  const configItems = {
    "UB-M01": [
      {
        configItemCode: "FAUCET",
        configItemName: "龙头系列",
        pricingMode: "fixed",
        options: [
          { optionCode: "F-STD", optionName: "哑光铬", priceDelta: 0, isEnabled: true, imageUrl: "https://picsum.photos/seed/faucet1/400/300" },
          { optionCode: "F-GOL", optionName: "拉丝金", priceDelta: 1200, isEnabled: true, imageUrl: "https://picsum.photos/seed/faucet2/400/300" }
        ]
      },
      {
        configItemCode: "WALL",
        configItemName: "墙面材质",
        pricingMode: "calculated",
        options: [
          { optionCode: "W-CER", optionName: "陶瓷岩板", unitPrice: 380, unit: "m²", isEnabled: true, imageUrl: "https://picsum.photos/seed/wall1/400/300" },
          { optionCode: "W-MAR", optionName: "意大利大理石", unitPrice: 850, unit: "m²", isEnabled: true, imageUrl: "https://picsum.photos/seed/wall2/400/300" }
        ]
      }
    ],
    "UB-M02": [
      {
        configItemCode: "FAUCET",
        configItemName: "龙头系列",
        pricingMode: "fixed",
        options: [
          { optionCode: "F-STD", optionName: "哑光铬", priceDelta: 0, isEnabled: true },
          { optionCode: "F-BLK", optionName: "曜石黑", priceDelta: 1500, isEnabled: true }
        ]
      }
    ]
  };

  const inputParameters = {
    "UB-M01": [
      { paramCode: "L", paramName: "长度", unit: "mm", defaultValue: 2000, minValue: 1200, maxValue: 4000, isRequired: true, isEnabled: true },
      { paramCode: "W", paramName: "宽度", unit: "mm", defaultValue: 1500, minValue: 1000, maxValue: 3000, isRequired: true, isEnabled: true },
      { paramCode: "H", paramName: "高度", unit: "mm", defaultValue: 2400, minValue: 2000, maxValue: 3000, isRequired: true, isEnabled: true }
    ],
    "UB-M02": [
      { paramCode: "L", paramName: "长度", unit: "mm", defaultValue: 3000, minValue: 1500, maxValue: 5000, isRequired: true, isEnabled: true },
      { paramCode: "W", paramName: "宽度", unit: "mm", defaultValue: 2000, minValue: 1500, maxValue: 4000, isRequired: true, isEnabled: true },
      { paramCode: "H", paramName: "高度", unit: "mm", defaultValue: 2600, minValue: 2200, maxValue: 3200, isRequired: true, isEnabled: true }
    ]
  };

  // API Routes
  app.get("/api/models", (req, res) => {
    res.json({ models });
  });

  app.get("/api/models/:modelCode/configuration", (req, res) => {
    const { modelCode } = req.params;
    const model = models.find(m => m.modelCode === modelCode);
    if (!model) return res.status(404).json({ message: "Model not found" });

    const items = configItems[modelCode as keyof typeof configItems] || [];
    const params = inputParameters[modelCode as keyof typeof inputParameters] || [];

    const selectedOptions: Record<string, string> = {};
    items.forEach(item => {
      selectedOptions[item.configItemCode] = item.options[0].optionCode;
    });

    const paramValues: Record<string, number> = {};
    params.forEach(p => {
      paramValues[p.paramCode] = p.defaultValue!;
    });

    res.json({
      model: { ...model, inputParameters: params, configItems: items },
      defaults: { modelCode, selectedOptionCodesByItemCode: selectedOptions, inputParameterValues: paramValues },
      preview: {
        pricingResult: {
          basePrice: model.basePrice,
          fixedOptionsTotal: 0,
          calculatedOptionsTotal: 0,
          grandTotal: model.basePrice,
          lines: [],
          issues: []
        },
        constraintResult: {
          disabledOptionCodesByItemCode: {},
          autoSwitches: [],
          warnings: [],
          violations: [],
          selectedOptionCodesByItemCode: selectedOptions,
          isValid: true
        }
      }
    });
  });

  app.post("/api/configurations/preview", (req, res) => {
    const { modelCode, selectedOptionCodesByItemCode, inputParameterValues } = req.body;
    const model = models.find(m => m.modelCode === modelCode);
    if (!model) return res.status(404).json({ message: "Model not found" });

    const items = configItems[modelCode as keyof typeof configItems] || [];
    let fixedTotal = 0;
    let calcTotal = 0;
    const lines: any[] = [];

    items.forEach(item => {
      const selectedOptionCode = selectedOptionCodesByItemCode[item.configItemCode];
      const option = item.options.find(o => o.optionCode === selectedOptionCode);
      if (option) {
        let lineTotal = 0;
        let qty = 1;
        if (item.pricingMode === "fixed") {
          lineTotal = option.priceDelta || 0;
          fixedTotal += lineTotal;
        } else {
          // Wall Area logic: 2 * (L + W) * H / 1e6 (assuming mm)
          const L = inputParameterValues["L"] || 0;
          const W = inputParameterValues["W"] || 0;
          const H = inputParameterValues["H"] || 0;
          qty = 2 * (L + W) * H / 1000000;
          lineTotal = qty * (option.unitPrice || 0);
          calcTotal += lineTotal;
        }
        lines.push({
          configItemCode: item.configItemCode,
          configItemName: item.configItemName,
          optionCode: option.optionCode,
          optionName: option.optionName,
          pricingMode: item.pricingMode,
          quantity: Number(qty.toFixed(2)),
          unitPrice: option.unitPrice || option.priceDelta || 0,
          lineTotal: Math.round(lineTotal),
          unit: option.unit,
          formulaSummary: item.pricingMode === "calculated" ? "2 * (L + W) * H" : undefined
        });
      }
    });

    res.json({
      modelCode,
      modelName: model.modelName,
      selectedOptionCodesByItemCode,
      inputParameterValues,
      disabledOptionCodesByItemCode: {},
      autoSwitches: [],
      warnings: [],
      violations: [],
      isValid: true,
      pricing: {
        basePrice: model.basePrice,
        fixedOptionsTotal: Math.round(fixedTotal),
        calculatedOptionsTotal: Math.round(calcTotal),
        grandTotal: Math.round(model.basePrice + fixedTotal + calcTotal),
        lines,
        issues: []
      }
    });
  });

  app.post("/api/quotes/generate", (req, res) => {
    res.json({ 
      message: "Success", 
      quote: { 
        quoteNo: "Q-" + Math.random().toString(36).substr(2, 9).toUpperCase(), 
        fileUrl: "#", 
        fileName: "Prestige_Quote.pdf" 
      } 
    });
  });

  app.post("/api/exports/generate", (req, res) => {
    res.json({ 
      message: "Success", 
      exportFile: { 
        recordNo: "REC-" + Math.random().toString(36).substr(2, 9).toUpperCase(), 
        fileUrl: "#", 
        fileName: "config.json" 
      } 
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
