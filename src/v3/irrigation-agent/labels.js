// Agent decisions and tool names in English and Urdu (shared by the irrigation page and its trace).
export const ACTIONS = {
  irrigate: { en: "Irrigate", ur: "پانی لگائیں", tone: "go" },
  reduce: { en: "Light irrigation", ur: "ہلکا پانی", tone: "go" },
  skip: { en: "No irrigation", ur: "پانی نہ لگائیں", tone: "rest" },
  wait_for_canal: { en: "Wait for canal", ur: "نہری باری کا انتظار", tone: "wait" },
  stress_warning: { en: "Water stress", ur: "پانی کی کمی", tone: "warn" },
  no_crop: { en: "No crop", ur: "فصل نہیں", tone: "rest" },
};
export const TOOLS = {
  get_farm_profile: { en: "Read your farm and logged irrigations", ur: "آپ کا کھیت اور درج آبپاشی دیکھی" },
  get_weather_forecast: { en: "Weather forecast", ur: "موسم کی پیشگوئی" },
  get_crop_stage: { en: "Crop stage and root depth", ur: "فصل کا مرحلہ اور جڑ کی گہرائی" },
  get_soil_water_status: { en: "Soil water now", ur: "زمین میں موجود پانی" },
  get_drought_status: { en: "District drought (AgriWatch)", ur: "ضلع میں خشک سالی (AgriWatch)" },
  plan_irrigation: { en: "7-day plan", ur: "7 دن کا منصوبہ" },
  simulate_option: { en: "Checked an alternative", ur: "متبادل کی جانچ" },
  submit_advice: { en: "Advice checked by the safety gate", ur: "مشورہ حفاظتی جانچ سے گزرا" },
};
