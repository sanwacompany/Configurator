/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { 
  ChevronRight, 
  Settings2, 
  CircleDollarSign, 
  FileText, 
  Download, 
  Package, 
  Maximize2, 
  AlertCircle, 
  CheckCircle2,
  Menu,
  X,
  Sparkles,
  Layers,
  ChevronDown
} from "lucide-react";

// Types derived from existing logic
type ModelListItem = {
  modelCode: string;
  modelName: string;
  description?: string;
  basePrice: number;
  sortOrder: number;
};

type InputParameter = {
  paramCode: string;
  paramName: string;
  unit: string;
  defaultValue?: number;
  minValue?: number;
  maxValue?: number;
  precision?: number;
  isRequired: boolean;
  isEnabled: boolean;
};

type ConfigOption = {
  optionCode: string;
  optionName: string;
  description?: string;
  imageUrl?: string;
  priceDelta?: number;
  unitPrice?: number;
  unit?: string;
  isEnabled: boolean;
};

type ConfigItem = {
  configItemCode: string;
  configItemName: string;
  description?: string;
  pricingMode: "fixed" | "calculated";
  options: ConfigOption[];
};

type PreviewLine = {
  configItemCode: string;
  configItemName: string;
  optionCode: string;
  optionName: string;
  pricingMode: "fixed" | "calculated";
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  unit?: string;
  formulaSummary?: string;
};

type PreviewResponse = {
  modelCode: string;
  modelName: string;
  selectedOptionCodesByItemCode: Record<string, string>;
  inputParameterValues: Record<string, number>;
  disabledOptionCodesByItemCode: Record<string, string[]>;
  autoSwitches: Array<{
    configItemCode: string;
    fromOptionCode?: string;
    toOptionCode: string;
    reason?: string;
  }>;
  warnings: string[];
  violations: Array<{
    configItemCode: string;
    reason: string;
  }>;
  isValid: boolean;
  pricing: {
    basePrice: number;
    fixedOptionsTotal: number;
    calculatedOptionsTotal: number;
    grandTotal: number;
    lines: PreviewLine[];
    issues: Array<{
      code: string;
      message: string;
    }>;
  };
};

type ModelConfigurationResponse = {
  model: {
    modelCode: string;
    modelName: string;
    description?: string;
    basePrice: number;
    inputParameters: InputParameter[];
    configItems: ConfigItem[];
  };
  defaults: {
    modelCode: string;
    selectedOptionCodesByItemCode: Record<string, string>;
    inputParameterValues: Record<string, number>;
  };
  preview: {
    pricingResult: PreviewResponse["pricing"];
    constraintResult: {
      disabledOptionCodesByItemCode: Record<string, string[]>;
      autoSwitches: PreviewResponse["autoSwitches"];
      warnings: string[];
      violations: PreviewResponse["violations"];
      selectedOptionCodesByItemCode: Record<string, string>;
      isValid: boolean;
    };
  };
};

function formatMoney(value: number) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function App() {
  const [models, setModels] = useState<ModelListItem[]>([]);
  const [selectedModelCode, setSelectedModelCode] = useState<string>("");
  const [configuration, setConfiguration] = useState<ModelConfigurationResponse | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [inputValues, setInputValues] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [isLoadingConfiguration, setIsLoadingConfiguration] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isGeneratingQuote, setIsGeneratingQuote] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [outputMessage, setOutputMessage] = useState<string>("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Load models initially
  useEffect(() => {
    async function loadModels() {
      setIsLoadingModels(true);
      try {
        const response = await fetch("/api/models");
        const data = (await response.json()) as { models: ModelListItem[] };
        setModels(data.models);
        if (data.models.length > 0) {
          setSelectedModelCode(data.models[0].modelCode);
        }
      } catch (error) {
        setErrorMessage("无法连接到服务器，请检查后端服务。");
      } finally {
        setIsLoadingModels(false);
      }
    }
    loadModels();
  }, []);

  // Load configuration when model changes
  useEffect(() => {
    if (!selectedModelCode) return;

    async function loadConfiguration() {
      setIsLoadingConfiguration(true);
      try {
        const response = await fetch(`/api/models/${selectedModelCode}/configuration`);
        const data = (await response.json()) as ModelConfigurationResponse;
        setConfiguration(data);
        setSelectedOptions(data.defaults.selectedOptionCodesByItemCode);
        setInputValues(data.defaults.inputParameterValues);
        setPreview({
          ...data.preview.constraintResult,
          pricing: data.preview.pricingResult,
          modelCode: data.model.modelCode,
          modelName: data.model.modelName,
          inputParameterValues: data.defaults.inputParameterValues,
        });
      } catch (error) {
        setErrorMessage("配置加载失败。");
      } finally {
        setIsLoadingConfiguration(false);
      }
    }
    loadConfiguration();
  }, [selectedModelCode]);

  // Request preview on changes
  useEffect(() => {
    if (!configuration) return;

    const abortController = new AbortController();
    async function requestPreview() {
      setIsPreviewing(true);
      try {
        const response = await fetch("/api/configurations/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelCode: configuration.model.modelCode,
            selectedOptionCodesByItemCode: selectedOptions,
            inputParameterValues: inputValues,
          }),
          signal: abortController.signal,
        });
        const data = (await response.json()) as PreviewResponse;
        setPreview(data);
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          console.error("Preview failed", error);
        }
      } finally {
        setIsPreviewing(false);
      }
    }
    
    const timeout = setTimeout(requestPreview, 300);
    return () => {
      clearTimeout(timeout);
      abortController.abort();
    };
  }, [configuration, inputValues, selectedOptions]);

  const activeModel = configuration?.model;
  const disabledMap = preview?.disabledOptionCodesByItemCode ?? {};
  const lineMap = useMemo(() => {
    return new Map((preview?.pricing.lines ?? []).map((line) => [line.configItemCode, line]));
  }, [preview]);

  const handleGenerateQuote = async () => {
    setIsGeneratingQuote(true);
    try {
      const resp = await fetch("/api/quotes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelCode: selectedModelCode,
          selectedOptionCodesByItemCode: preview?.selectedOptionCodesByItemCode ?? selectedOptions,
          inputParameterValues: inputValues,
        }),
      });
      const data = await resp.json();
      if (data.quote?.fileUrl) window.open(data.quote.fileUrl, "_blank");
      setOutputMessage(`报价已生成: ${data.quote?.quoteNo}`);
    } catch (e) {
      setErrorMessage("生成报价失败");
    } finally {
      setIsGeneratingQuote(false);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const resp = await fetch("/api/exports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelCode: selectedModelCode,
          selectedOptionCodesByItemCode: preview?.selectedOptionCodesByItemCode ?? selectedOptions,
          inputParameterValues: inputValues,
        }),
      });
      const data = await resp.json();
      if (data.exportFile?.fileUrl) window.open(data.exportFile.fileUrl, "_blank");
      setOutputMessage(`配置已导出: ${data.exportFile?.recordNo}`);
    } catch (e) {
      setErrorMessage("导出失败");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink selection:bg-ink selection:text-white">
      {/* Editorial Header */}
      <header className="h-20 px-8 md:px-12 flex items-center justify-between border-b editorial-border bg-white">
        <div className="text-xs tracking-[0.2em] font-bold">星筑科技整体卫浴配置器</div>
        <nav className="hidden md:flex gap-12 text-[11px] uppercase tracking-[0.2em] opacity-60 font-semibold">
          {["Collection", "Engineering", "Philosophy"].map((item) => (
            <button key={item} className="hover:opacity-100 transition-opacity">
              {item}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-6">
          <div className="text-[10px] uppercase tracking-widest font-bold opacity-40">EN / CN</div>
          <button className="md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Top Branding Bar - Model Switcher as Protagonist */}
        <section className="w-full bg-white border-b editorial-border p-8 md:px-12 flex flex-col md:flex-row items-center justify-between gap-12">
          <div className="flex-1 flex items-center gap-12 focus-within:z-10">
            {/* Model Navigator - Large and Prominent */}
            <div className="flex items-center gap-4">
              <div className="micro-label !opacity-100 font-bold vertical-text py-1">选择您的系列</div>
              <div className="flex gap-2">
                {models.map((model, idx) => {
                  const isActive = selectedModelCode === model.modelCode;
                  return (
                    <button 
                      key={model.modelCode}
                      onClick={() => setSelectedModelCode(model.modelCode)}
                      className={`relative px-6 py-4 transition-all duration-500 flex flex-col items-start ${
                        isActive ? "bg-ink text-white" : "hover:bg-neutral-50 border editorial-border"
                      }`}
                    >
                      <span className={`text-[10px] font-bold mb-1 ${isActive ? "opacity-40" : "opacity-20"}`}>0{idx + 1}</span>
                      <span className="serif text-xl md:text-2xl italic leading-none">{model.modelName.split(' ').pop()}</span>
                      {isActive && (
                        <motion.div 
                          layoutId="active-model-under"
                          className="absolute bottom-0 left-0 right-0 h-1 bg-white/20"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Branding - Supporting Role */}
            <AnimatePresence mode="wait">
              <motion.div 
                key={selectedModelCode}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.4 }}
                className="max-w-md border-l-2 border-ink pl-8"
              >
                <h2 className="serif text-2xl italic leading-tight text-ink mb-1">
                  {activeModel?.modelName}
                </h2>
                <p className="text-[11px] uppercase tracking-widest font-medium text-ink/40 leading-relaxed max-w-sm">
                  {activeModel?.description || "精选工艺与现代审美的结合。"}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-12">
            <div className="text-right">
              <div className="micro-label opacity-30 italic mb-1 tracking-[0.2em]">TOTAL VALUATION</div>
              <div className="serif text-4xl font-light tracking-tighter">
                {preview?.pricing.grandTotal ? formatMoney(preview.pricing.grandTotal) : "—"}
              </div>
            </div>
          </div>
        </section>

        {/* Full Width Configuration Area */}
        <section className="w-full flex-1 bg-paper overflow-y-auto">
          <div className="max-w-7xl mx-auto p-12 space-y-20">
            {/* Parameters - Spread out */}
            {activeModel?.inputParameters.length ? (
              <div className="space-y-6">
                <div className="flex justify-between items-end border-b editorial-border pb-4">
                  <div className="micro-label !opacity-100 font-bold">01 — 规格尺寸 — Dimensions</div>
                  <div className="text-[10px] opacity-30 italic">Step One</div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
                  {activeModel.inputParameters.map((param) => (
                    <div key={param.paramCode} className="space-y-2">
                      <label className="text-[9px] uppercase tracking-[0.2em] font-bold opacity-40">{param.paramName}</label>
                      <div className="relative group">
                        <input 
                          type="number"
                          value={inputValues[param.paramCode] || ""}
                          onChange={(e) => setInputValues(prev => ({ ...prev, [param.paramCode]: Number(e.target.value) }))}
                          className="w-full bg-white border editorial-border px-4 py-3 text-sm font-bold outline-none focus:border-ink focus:shadow-sm transition-all"
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] uppercase tracking-tighter opacity-20 font-mono">
                          {param.unit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Configuration Items - Spread out in wider grid */}
            {activeModel?.configItems.map((item, idx) => (
              <div key={item.configItemCode} className="space-y-6">
                <div className="flex justify-between items-end border-b editorial-border pb-4">
                  <div className="micro-label !opacity-100 font-bold">0{idx + 2} — {item.configItemName}</div>
                  <div className="text-[10px] opacity-30 italic">Selection Area</div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {item.options.map((option) => {
                    const isSelected = preview?.selectedOptionCodesByItemCode[item.configItemCode] === option.optionCode;
                    const isDisabled = disabledMap[item.configItemCode]?.includes(option.optionCode);
                    
                    return (
                      <button
                        key={option.optionCode}
                        disabled={isDisabled}
                        onClick={() => setSelectedOptions(prev => ({ ...prev, [item.configItemCode]: option.optionCode }))}
                        className={`group relative p-4 text-left border transition-all duration-500 flex flex-col gap-4 h-full ${
                          isSelected 
                            ? "bg-ink text-white border-ink shadow-xl ring-1 ring-white/10" 
                            : "bg-white editorial-border hover:border-ink/50 hover:shadow-md"
                        } ${isDisabled ? "opacity-20 cursor-not-allowed grayscale" : ""}`}
                      >
                        {/* Thumbnail - Larger on full width */}
                        <div className={`w-full aspect-video bg-neutral-100 editorial-border overflow-hidden relative ${isSelected ? "border-white/10" : ""}`}>
                          {option.imageUrl ? (
                            <img 
                              src={option.imageUrl} 
                              alt={option.optionName} 
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" 
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center opacity-10">
                              <Package className="w-8 h-8" />
                            </div>
                          )}
                          <div className={`absolute inset-0 transition-opacity duration-500 ${isSelected ? "bg-ink/5 opacity-100" : "bg-black/0 opacity-0 group-hover:opacity-10"}`} />
                        </div>

                        <div className="flex-1 flex flex-col pt-1">
                          <div className="flex justify-between items-start mb-2">
                            <div className="text-[13px] font-bold uppercase tracking-[0.1em] leading-tight">{option.optionName}</div>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-white" />}
                          </div>
                          <div className="flex justify-between items-end mt-auto pt-3 border-t border-current/10">
                            <span className="text-[9px] font-mono opacity-40 tracking-widest">{option.optionCode}</span>
                            <span className={`text-[11px] font-bold ${isSelected ? "text-white" : "text-ink"}`}>
                              {item.pricingMode === "fixed" ? (
                                `+ ${formatMoney(option.priceDelta || 0)}`
                              ) : (
                                `${formatMoney(option.unitPrice || 0)} / ${option.unit}`
                              )}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Pricing Summary - Final Block */}
            <div className="pt-20 border-t-4 border-ink space-y-12 pb-24">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-end">
                <div className="space-y-6">
                  {/* Feedback */}
                  <AnimatePresence>
                    {(preview?.autoSwitches.length || preview?.warnings.length || errorMessage || outputMessage) && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-6 bg-white border editorial-border space-y-4"
                      >
                        <div className="micro-label italic flex items-center gap-2 text-ink/40 font-bold">
                          <AlertCircle className="w-4 h-4" />
                          系统合规日志 — Verification Log
                        </div>
                        <div className="space-y-2">
                          {preview?.autoSwitches.map((item, id) => (
                            <div key={id} className="text-[10px] leading-relaxed opacity-60 flex gap-3">
                              <span className="font-bold underline decoration-ink/20">Adjustment</span>
                              <span>{item.reason || "已根据技术规范自动校准配置参数。"}</span>
                            </div>
                          ))}
                          {errorMessage && <p className="text-red-500 text-[10px] font-bold">Error: {errorMessage}</p>}
                          {outputMessage && <p className="text-green-700 text-[10px] font-bold uppercase tracking-widest">{outputMessage}</p>}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="space-y-8 flex flex-col items-center justify-center text-center">
                  <div className="flex flex-col items-center gap-2">
                    <span className="serif text-3xl italic font-bold">配置总价 — TOTAL VALUATION</span>
                    <motion.span 
                      key={preview?.pricing.grandTotal}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-7xl font-light tracking-tighter leading-none"
                    >
                      {formatMoney(preview?.pricing.grandTotal || 0)}
                    </motion.span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 w-full">
                    <button 
                      onClick={handleGenerateQuote}
                      disabled={isGeneratingQuote || !preview?.isValid}
                      className="editorial-button-primary !py-5 text-sm"
                    >
                      {isGeneratingQuote ? "COMMENCING..." : "完成并生成报价"}
                    </button>
                    <button 
                      onClick={handleExport}
                      disabled={isExporting || !preview?.isValid}
                      className="editorial-button-outline !py-5 text-sm"
                    >
                      {isExporting ? "EXPORTING..." : "导出配置清单报告"}
                    </button>
                  </div>

                  <div className="flex justify-between items-center micro-label opacity-30 pt-4">
                    <span>© 2026 星筑科技</span>
                    <div className="flex gap-6">
                      <span>2-Week Fulfillment</span>
                      <span>Global Logistics</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="h-12 border-t editorial-border flex items-center justify-center bg-white px-12">
        <div className="micro-label opacity-30">© 2026 星筑科技 • All Assets Proprietary</div>
      </footer>
    </div>
  );
}
