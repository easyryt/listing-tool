export const claimEndpoint = (process.env.NEXT_PUBLIC_API_URL || "https://listing-tool-backend-b2xk.onrender.com/api")
  .trim().replace(/\/+$/, "") + "/claim-shipments";
