// Sample data for the Yield Risk page only (no yield model is connected yet).
// Every other page uses real data from Supabase and the AgriWatch forecast API.

export const currentFarmer = {
  name: "Muhammad Aslam",
  district: "Bahawalpur",
  tehsil: "Ahmedpur East",
  crop: "Cotton",
  farmSize: "8 acres",
  language: "English",
};

export const yieldRisk = {
  score: "High",
  percent: 68,
  factors: [
    "SPI-3 rainfall deficit of 38% this season",
    "Soil moisture 14%, below the 20% threshold for cotton boll development",
    "NDVI trending down over the last 3 satellite passes",
  ],
  mitigation: [
    "Prioritize irrigation during flowering/boll stage over vegetative stage",
    "Apply potassium-based fertilizer to improve drought tolerance",
    "Register any crop damage through the Complaints tab for PDMA assistance",
  ],
};

