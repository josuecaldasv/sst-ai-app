// app/actions.ts
"use server";

import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";

// Cliente en Virginia
const client = new BedrockRuntimeClient({ region: "us-east-1" });

export async function analyzeSentiment(text: string) {
  // 1. Prompt: Instrucciones para Amazon Nova
  const prompt = `
    Analiza el siguiente texto y responde ÚNICAMENTE con un objeto JSON válido.
    Formato requerido: { "sentiment": "Positivo/Negativo/Neutral", "suggestion": "Breve recomendación" }.
    
    Texto a analizar: "${text}"
  `;

  // 2. CONFIGURACIÓN NUEVA (Formato Amazon Nova)
  // Nova usa estructura de "messages" y parámetros snake_case
  const payload = {
    inferenceConfig: {
      max_new_tokens: 1000,
      temperature: 0.0,
    },
    // System prompts son instrucciones generales (opcional, pero recomendado en Nova)
    system: [
        { text: "Eres un experto en análisis de sentimientos que solo habla en JSON." }
    ],
    messages: [
      {
        role: "user",
        content: [
          { text: prompt }
        ]
      }
    ]
  };

  // 3. Comando con el ID del modelo que SÍ tienes
  const command = new InvokeModelCommand({
    modelId: "us.amazon.nova-2-lite-v1:0",  // <--- EL MODELO ELEGIDO DE TU LISTA
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(payload),
  });

  try {
    const response = await client.send(command);
    
    // 4. Decodificar respuesta (El formato de respuesta de Nova también es diferente)
    const decodedResponseBody = new TextDecoder().decode(response.body);
    const jsonBody = JSON.parse(decodedResponseBody);
    
    // RUTA DE RESPUESTA NOVA: output -> message -> content -> text
    const aiText = jsonBody.output.message.content[0].text;
    
    // Limpieza de JSON (Nova es muy charlatan a veces)
    const jsonStart = aiText.indexOf('{');
    const jsonEnd = aiText.lastIndexOf('}') + 1;
    
    if (jsonStart === -1 || jsonEnd === -1) {
        throw new Error("La IA no devolvió un JSON válido: " + aiText);
    }

    const cleanJson = aiText.substring(jsonStart, jsonEnd);
    return JSON.parse(cleanJson);

  } catch (error: any) {
    console.error("🔴 ERROR DETALLADO NOVA:", error);
    // Verificamos si es error de acceso o de formato
    if (error.name === 'ValidationException') {
        console.error("El formato del payload no le gustó a Nova. Revisa inferenceConfig.");
    }
    return { 
      sentiment: "Error Técnico", 
      suggestion: `Fallo: ${error.name} - ${error.message || JSON.stringify(error)}` 
    };
  }
}