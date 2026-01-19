/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "sst-ai-app",
      // Si es producción, protegemos los recursos. Si es dev, limpiamos al terminar.
      removal: input?.stage === "production" ? "retain" : "remove",
      home: "aws",
      providers: {
        aws: {
          // Tu estrategia Multi-Cuenta (Dev vs Prod)
          profile: input.stage === "production" ? "acme-production" : "acme-dev",
          region: "us-east-1", // CRUCIAL: Bedrock siempre está disponible aquí
        },
      },
    };
  },
  async run() {
    // Desplegamos Next.js
    new sst.aws.Nextjs("MyAIWeb", {
      // AQUÍ ESTÁ LA CLAVE DE SEGURIDAD:
      // En lugar de dar permisos de Administrador, damos permiso SOLO para invocar modelos.
      permissions: [
        {
          actions: ["bedrock:InvokeModel"],
          resources: ["*"], 
        },
      ],
    });
  },
});