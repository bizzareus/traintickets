import type { HomeLang } from "./home-langs";

export type SiteFooterCopy = {
  blurb: string;
  resources: string;
  tatkal: string;
  chartVacancy: string;
  pnr: string;
  guides: string;
  glossary: string;
  topRoutes: string;
  routes: [string, string, string, string, string, string];
  chartTimes: string;
  browseCharts: string;
  foodMenu: string;
  browseFood: string;
  rights: string;
  about: string;
  contact: string;
  refund: string;
  privacy: string;
  terms: string;
  disclaimer: string;
  madeBefore: string;
  love: string;
  madeMiddle: string;
  madeAfter: string;
};

const en: SiteFooterCopy = {
  blurb:
    "Find confirmed train tickets and predict waiting list confirmations across Indian Railways.",
  resources: "Resources",
  tatkal: "Tatkal Planner & Clock",
  chartVacancy: "Chart Vacancy & Coach Map",
  pnr: "PNR Status",
  guides: "Guides",
  glossary: "Railway Glossary",
  topRoutes: "Top Routes",
  routes: [
    "Delhi to Mumbai (Rajdhani 12952)",
    "Delhi to Patna (Rajdhani 12310)",
    "Mumbai to Bengaluru (Udyan 11301)",
    "Chennai to Bengaluru (Shatabdi 12007)",
    "Kolkata to Delhi (Rajdhani 12301)",
    "Mumbai to Ahmedabad (Shatabdi 12009)",
  ],
  chartTimes: "Chart Times",
  browseCharts: "Browse train chart times",
  foodMenu: "Food Menu",
  browseFood: "Browse train food menus",
  rights: "All rights reserved.",
  about: "About Us",
  contact: "Contact Us",
  refund: "Request Refund",
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  disclaimer: "Disclaimer",
  madeBefore: "Made with ",
  love: "love",
  madeMiddle: " by ",
  madeAfter: "",
};

export const SITE_FOOTER: Record<HomeLang, SiteFooterCopy> = {
  en,
  hi: {
    blurb:
      "भारतीय रेल पर कन्फर्म ट्रेन टिकट खोजें और वेटिंग लिस्ट कन्फर्मेशन का अंदाज़ा लगाएँ।",
    resources: "संसाधन",
    tatkal: "तत्काल प्लानर और घड़ी",
    chartVacancy: "चार्ट वेकेंसी और कोच मैप",
    pnr: "PNR स्टेटस",
    guides: "गाइड",
    glossary: "रेलवे शब्दावली",
    topRoutes: "मुख्य रूट",
    routes: [
      "दिल्ली से मुंबई (राजधानी 12952)",
      "दिल्ली से पटना (राजधानी 12310)",
      "मुंबई से बेंगलुरु (उद्यान 11301)",
      "चेन्नई से बेंगलुरु (शताब्दी 12007)",
      "कोलकाता से दिल्ली (राजधानी 12301)",
      "मुंबई से अहमदाबाद (शताब्दी 12009)",
    ],
    chartTimes: "चार्ट टाइम",
    browseCharts: "ट्रेन चार्ट टाइम देखें",
    foodMenu: "फूड मेन्यू",
    browseFood: "ट्रेन फूड मेन्यू देखें",
    rights: "सर्वाधिकार सुरक्षित।",
    about: "हमारे बारे में",
    contact: "संपर्क करें",
    refund: "रिफंड का अनुरोध",
    privacy: "प्राइवेसी पॉलिसी",
    terms: "सेवा की शर्तें",
    disclaimer: "अस्वीकरण",
    madeBefore: "",
    love: "प्यार",
    madeMiddle: " से ",
    madeAfter: " ने बनाया",
  },
  mr: {
    blurb:
      "भारतीय रेल्वेवर कन्फर्म ट्रेन तिकीट शोधा आणि वेटिंग लिस्ट कन्फर्मेशनचा अंदाज घ्या.",
    resources: "साधने",
    tatkal: "तत्काल प्लॅनर आणि घड्याळ",
    chartVacancy: "चार्ट व्हेकन्सी आणि कोच नकाशा",
    pnr: "PNR स्टेटस",
    guides: "मार्गदर्शक",
    glossary: "रेल्वे शब्दकोश",
    topRoutes: "मुख्य मार्ग",
    routes: [
      "दिल्ली ते मुंबई (राजधानी 12952)",
      "दिल्ली ते पाटणा (राजधानी 12310)",
      "मुंबई ते बेंगळुरू (उद्यान 11301)",
      "चेन्नई ते बेंगळुरू (शताब्दी 12007)",
      "कोलकाता ते दिल्ली (राजधानी 12301)",
      "मुंबई ते अहमदाबाद (शताब्दी 12009)",
    ],
    chartTimes: "चार्ट वेळ",
    browseCharts: "ट्रेन चार्ट वेळ पहा",
    foodMenu: "जेवण मेनू",
    browseFood: "ट्रेन जेवण मेनू पहा",
    rights: "सर्व हक्क राखीव.",
    about: "आमच्याबद्दल",
    contact: "संपर्क",
    refund: "रिफंड विनंती",
    privacy: "गोपनीयता धोरण",
    terms: "सेवा अटी",
    disclaimer: "अस्वीकरण",
    madeBefore: "",
    love: "प्रेम",
    madeMiddle: " सह ",
    madeAfter: " ने बनवले",
  },
  bn: {
    blurb:
      "ভারতীয় রেলে কনফার্ম ট্রেন টিকিট খুঁজুন এবং ওয়েটিং লিস্ট কনফার্মেশনের সম্ভাবনা দেখুন।",
    resources: "রিসোর্স",
    tatkal: "তৎকাল প্ল্যানার ও ঘড়ি",
    chartVacancy: "চার্ট ভ্যাকেন্সি ও কোচ ম্যাপ",
    pnr: "PNR স্ট্যাটাস",
    guides: "গাইড",
    glossary: "রেলওয়ে শব্দকোষ",
    topRoutes: "জনপ্রিয় রুট",
    routes: [
      "দিল্লি থেকে মুম্বই (রাজধানী 12952)",
      "দিল্লি থেকে পাটনা (রাজধানী 12310)",
      "মুম্বই থেকে বেঙ্গালুরু (উদয়ন 11301)",
      "চেন্নাই থেকে বেঙ্গালুরু (শতাব্দী 12007)",
      "কলকাতা থেকে দিল্লি (রাজধানী 12301)",
      "মুম্বই থেকে আহমেদাবাদ (শতাব্দী 12009)",
    ],
    chartTimes: "চার্ট টাইম",
    browseCharts: "ট্রেনের চার্ট টাইম দেখুন",
    foodMenu: "খাবারের মেনু",
    browseFood: "ট্রেনের খাবারের মেনু দেখুন",
    rights: "সর্বস্বত্ব সংরক্ষিত।",
    about: "আমাদের সম্পর্কে",
    contact: "যোগাযোগ",
    refund: "রিফান্ডের অনুরোধ",
    privacy: "গোপনীয়তা নীতি",
    terms: "সেবার শর্ত",
    disclaimer: "দাবিত্যাগ",
    madeBefore: "",
    love: "ভালোবাসা",
    madeMiddle: " দিয়ে ",
    madeAfter: " বানিয়েছেন",
  },
  ta: {
    blurb:
      "இந்திய ரயில்களில் உறுதிசெய்யப்பட்ட டிக்கெட்டுகளைத் தேடுங்கள், காத்திருப்பு உறுதி வாய்ப்பை அறியுங்கள்.",
    resources: "வளங்கள்",
    tatkal: "தற்கால் திட்டமிடுபவர் மற்றும் கடிகாரம்",
    chartVacancy: "சார்ட் காலி இடம் மற்றும் பெட்டி வரைபடம்",
    pnr: "PNR நிலை",
    guides: "வழிகாட்டிகள்",
    glossary: "ரயில்வே சொற்களஞ்சியம்",
    topRoutes: "முக்கிய வழிகள்",
    routes: [
      "டெல்லி முதல் மும்பை (ராஜ்தானி 12952)",
      "டெல்லி முதல் பாட்னா (ராஜ்தானி 12310)",
      "மும்பை முதல் பெங்களூரு (உதயன் 11301)",
      "சென்னை முதல் பெங்களூரு (சதாப்தி 12007)",
      "கொல்கத்தா முதல் டெல்லி (ராஜ்தானி 12301)",
      "மும்பை முதல் அகமதாபாத் (சதாப்தி 12009)",
    ],
    chartTimes: "சார்ட் நேரம்",
    browseCharts: "ரயில் சார்ட் நேரங்களைப் பாருங்கள்",
    foodMenu: "உணவு பட்டியல்",
    browseFood: "ரயில் உணவு பட்டியலைப் பாருங்கள்",
    rights: "அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.",
    about: "எங்களைப் பற்றி",
    contact: "தொடர்பு",
    refund: "பணத்திரும்பக் கோரிக்கை",
    privacy: "தனியுரிமைக் கொள்கை",
    terms: "சேவை விதிமுறைகள்",
    disclaimer: "பொறுப்புத்துறப்பு",
    madeBefore: "",
    love: "அன்பு",
    madeMiddle: " உடன் ",
    madeAfter: " உருவாக்கினார்",
  },
  te: {
    blurb:
      "భారతీయ రైల్వేలో కన్ఫర్మ్ టిక్కెట్లు వెతకండి, వెయిటింగ్ లిస్ట్ కన్ఫర్మేషన్ అవకాశం తెలుసుకోండి.",
    resources: "వనరులు",
    tatkal: "తత్కాల్ ప్లానర్ మరియు గడియారం",
    chartVacancy: "చార్ట్ ఖాళీలు మరియు కోచ్ మ్యాప్",
    pnr: "PNR స్థితి",
    guides: "గైడ్లు",
    glossary: "రైల్వే పదకోశం",
    topRoutes: "ముఖ్య మార్గాలు",
    routes: [
      "ఢిల్లీ నుండి ముంబై (రాజధాని 12952)",
      "ఢిల్లీ నుండి పాట్నా (రాజధాని 12310)",
      "ముంబై నుండి బెంగళూరు (ఉదయన్ 11301)",
      "చెన్నై నుండి బెంగళూరు (శతాబ్ది 12007)",
      "కోల్‌కతా నుండి ఢిల్లీ (రాజధాని 12301)",
      "ముంబై నుండి అహ్మదాబాద్ (శతాబ్ది 12009)",
    ],
    chartTimes: "చార్ట్ సమయాలు",
    browseCharts: "రైలు చార్ట్ సమయాలు చూడండి",
    foodMenu: "ఆహార మెనూ",
    browseFood: "రైలు ఆహార మెనూ చూడండి",
    rights: "అన్ని హక్కులు రిజర్వ్.",
    about: "మా గురించి",
    contact: "సంప్రదించండి",
    refund: "రీఫండ్ అభ్యర్థన",
    privacy: "గోప్యతా విధానం",
    terms: "సేవా నిబంధనలు",
    disclaimer: "నిరాకరణ",
    madeBefore: "",
    love: "ప్రేమ",
    madeMiddle: " తో ",
    madeAfter: " తయారు చేశారు",
  },
  ml: {
    blurb:
      "ഇന്ത്യൻ റെയിൽവേയിൽ കൺഫേംഡ് ട്രെയിൻ ടിക്കറ്റുകൾ കണ്ടെത്തുക, വെയ്റ്റിംഗ് ലിസ്റ്റ് കൺഫർമേഷൻ സാധ്യത അറിയുക.",
    resources: "വിഭവങ്ങൾ",
    tatkal: "തത്കാൽ പ്ലാനറും ക്ലോക്കും",
    chartVacancy: "ചാർട്ട് ഒഴിവും കോച്ച് മാപ്പും",
    pnr: "PNR സ്റ്റാറ്റസ്",
    guides: "ഗൈഡുകൾ",
    glossary: "റെയിൽവേ പദാവലി",
    topRoutes: "പ്രധാന റൂട്ടുകൾ",
    routes: [
      "ഡൽഹി മുതൽ മുംബൈ (രാജധാനി 12952)",
      "ഡൽഹി മുതൽ പട്ന (രാജധാനി 12310)",
      "മുംബൈ മുതൽ ബെംഗളൂരു (ഉദയൻ 11301)",
      "ചെന്നൈ മുതൽ ബെംഗളൂരു (ശതാബ്ദി 12007)",
      "കൊൽക്കത്ത മുതൽ ഡൽഹി (രാജധാനി 12301)",
      "മുംബൈ മുതൽ അഹമ്മദാബാദ് (ശതാബ്ദി 12009)",
    ],
    chartTimes: "ചാർട്ട് സമയം",
    browseCharts: "ട്രെയിൻ ചാർട്ട് സമയം കാണുക",
    foodMenu: "ഭക്ഷണ മെനു",
    browseFood: "ട്രെയിൻ ഭക്ഷണ മെനു കാണുക",
    rights: "എല്ലാ അവകാശങ്ങളും നിക്ഷിപ്തം.",
    about: "ഞങ്ങളെക്കുറിച്ച്",
    contact: "ബന്ധപ്പെടുക",
    refund: "റീഫണ്ട് അഭ്യർത്ഥന",
    privacy: "സ്വകാര്യതാ നയം",
    terms: "സേവന നിബന്ധനകൾ",
    disclaimer: "നിരാകരണം",
    madeBefore: "",
    love: "സ്നേഹം",
    madeMiddle: " കൊണ്ട് ",
    madeAfter: " ഉണ്ടാക്കി",
  },
};
