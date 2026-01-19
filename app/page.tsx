// app/page.tsx
"use client"; // Componente interactivo del cliente

import { useState } from "react";
import { analyzeSentiment } from "./actions"; // Importamos la función del paso 4

export default function Home() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input) return;
    
    setLoading(true);
    setResult(null); // Limpiar resultado anterior
    
    // Llamada mágica al servidor (RPC)
    const data = await analyzeSentiment(input);
    
    setResult(data);
    setLoading(false);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 bg-gray-900 text-white font-sans">
      <div className="w-full max-w-2xl bg-gray-800 p-8 rounded-xl shadow-2xl border border-gray-700">
        <h1 className="text-3xl font-bold mb-2 text-blue-400">🤖 Detector de Emociones</h1>
        <p className="text-gray-400 mb-6">Desarrollado con SST v3 + AWS Bedrock</p>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <textarea
            className="w-full p-4 rounded-lg bg-gray-900 border border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition text-gray-100 placeholder-gray-500"
            rows={4}
            placeholder="Ejemplo: Estoy furioso porque mi pedido llegó roto y nadie me contesta."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          
          <button
            type="submit"
            disabled={loading}
            className={`w-full py-3 px-6 rounded-lg font-bold text-lg transition ${
              loading 
                ? "bg-gray-600 cursor-not-allowed" 
                : "bg-blue-600 hover:bg-blue-500 active:scale-[0.98]"
            }`}
          >
            {loading ? "Analizando..." : "Analizar Sentimiento"}
          </button>
        </form>

        {result && (
          <div className={`mt-8 p-6 rounded-lg border ${
             result.sentiment?.includes("Positivo") ? "bg-green-900/30 border-green-500/50" :
             result.sentiment?.includes("Negativo") ? "bg-red-900/30 border-red-500/50" :
             "bg-yellow-900/30 border-yellow-500/50"
          }`}>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-2xl">
                {result.sentiment?.includes("Positivo") ? "😃" : 
                 result.sentiment?.includes("Negativo") ? "😡" : "😐"}
              </span>
              <h2 className="text-xl font-bold">{result.sentiment}</h2>
            </div>
            <p className="text-gray-300 italic">"{result.suggestion}"</p>
          </div>
        )}
      </div>
    </main>
  );
}