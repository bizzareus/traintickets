export type ChartVacancyCopy = {
  lang: "en" | "hi";
  title: string;
  description: string;
  canonical: string;
  h1: string;
  subtitle: string;
  sections: { heading: string; level: "h2" | "h3"; paragraphs: string[] }[];
  faqs: { q: string; a: string }[];
  relatedLabel: string;
  related: { href: string; label: string }[];
};

const EN_FAQS = [
  {
    q: "When does chart vacancy show up?",
    a: "Once the train's chart is prepared, usually about 8 to 10 hours before departure for the first chart (or 21:00 IST the previous evening for trains departing before 14:00), with a second chart made closer to the train leaving. Until then there's nothing to show; check back in that window and the freed-up berths will appear coach by coach.",
  },
  {
    q: "Can I still book a vacant berth after the chart is ready?",
    a: "Yes. Berths left empty after charting are sold as current-availability tickets, with a real coach and berth number. That window stays open until roughly 30 minutes before departure, so a vacant berth here is often the quickest route to a confirmed last-minute seat.",
  },
  {
    q: "What do coach codes like S1, B2 or A1 mean?",
    a: "The letter is the class and the number is its order in the train. S is Sleeper, B is AC 3-tier, A is AC 2-tier, H is AC First, C is Chair Car, D is Second Sitting, so B2 is the second AC 3-tier coach from that class's first one.",
  },
];

export const CHART_VACANCY_COPY: Record<"en" | "hi", ChartVacancyCopy> = {
  en: {
    lang: "en",
    title: "Train Chart Vacancy: Empty Berth & Coach Map",
    description:
      "Check Indian Railways train chart vacancy and empty berths coach-wise on a visual map. Book last-minute current-availability tickets.",
    canonical: "/chart-vacancy",
    h1: "Train Chart Vacancy",
    subtitle: "Indian Railways train chart and vacant berth availability",
    sections: [
      {
        heading: "What is IRCTC chart vacancy?",
        level: "h2",
        paragraphs: [
          "A few hours before a train departs, Railways freezes the final passenger list. That is the reservation chart, and chart vacancy is whatever is still empty once it is drawn up: berths freed by cancellations, plus quota seats nobody booked. Those go back on sale as current-availability tickets, sometimes right up to half an hour before departure. Put in your train, date and boarding point above and the page shows how many berths are open in each coach.",
        ],
      },
      {
        heading: "How do I check chart vacancy for my train?",
        level: "h2",
        paragraphs: [
          "Start with the train (number or name, either works), then the travel date and the station you're boarding from. Open a coach such as S4 or B2 to see its berth map. Travelling only part of the route? Add your destination and the map narrows to berths that are free on just that leg, which is where a lot of otherwise-hidden seats turn up.",
        ],
      },
      {
        heading: "Spotting a berth you can actually book",
        level: "h3",
        paragraphs: [
          "A fully empty berth is the easy case. The ones people miss are part-booked berths: a seat taken only between two later stations that sits free for your stretch. The map shows both, so even when the booking page flashes regret you can often find a berth that's confirmed end-to-end for your journey.",
        ],
      },
      {
        heading: "Reading the coach map",
        level: "h3",
        paragraphs: [
          "Each bay mirrors the real coach: Lower (L), Middle (M) and Upper (U) run down the main side, with Side Lower (SL) and Side Upper (SU) along the aisle. It pays to glance at this before booking, since a side-upper is a rough draw for an overnight trip and the map tells you exactly what you're getting.",
        ],
      },
    ],
    faqs: EN_FAQS,
    relatedLabel: "Related",
    related: [
      { href: "/chart-times", label: "train chart preparation times" },
      { href: "/pnr-status", label: "PNR status check" },
      { href: "/routes", label: "city to city train routes" },
      { href: "/hi/chart-vacancy", label: "चार्ट वेकेंसी (Hindi)" },
    ],
  },
  hi: {
    lang: "hi",
    title: "चार्ट वेकेंसी: खाली बर्थ और कोच मैप",
    description:
      "भारतीय रेल की चार्ट वेकेंसी और खाली बर्थ कोच-दर-कोच मैप पर देखें। चार्ट तैयार होने के बाद current availability (CURR_AVBL) कन्फर्म टिकट खोजें।",
    canonical: "/hi/chart-vacancy",
    h1: "ट्रेन चार्ट वेकेंसी",
    subtitle: "भारतीय रेलवे का चार्ट और खाली बर्थ की उपलब्धता",
    sections: [
      {
        heading: "IRCTC चार्ट वेकेंसी क्या होती है?",
        level: "h2",
        paragraphs: [
          "ट्रेन छूटने से कुछ घंटे पहले रेलवे यात्री सूची को अंतिम रूप देती है। यही आरक्षण चार्ट है। चार्ट वेकेंसी वे बर्थ हैं जो चार्ट बनने के बाद भी खाली रहती हैं: कैंसिलेशन से खाली हुई सीटें और कोटा की बिना बिकी बर्थ। ये current availability (CURR_AVBL) के रूप में फिर बिकती हैं, अक्सर प्रस्थान से करीब 30 मिनट पहले तक। ऊपर ट्रेन, तारीख और बोर्डिंग स्टेशन डालें, पेज हर कोच में खुली बर्थ दिखाता है।",
        ],
      },
      {
        heading: "अपनी ट्रेन की चार्ट वेकेंसी कैसे जांचें?",
        level: "h2",
        paragraphs: [
          "पहले ट्रेन नंबर या नाम चुनें, फिर यात्रा की तारीख और जिस स्टेशन से आप चढ़ रहे हैं। S4 या B2 जैसा कोच खोलकर बर्थ मैप देखें। अगर आप पूरा रूट नहीं जा रहे, गंतव्य जोड़ें। मैप सिर्फ आपके हिस्से पर खाली बर्थ दिखाएगा, जहां अक्सर छिपी हुई कन्फर्म सीटें मिलती हैं।",
        ],
      },
      {
        heading: "कौन सी बर्थ सच में बुक हो सकती है?",
        level: "h3",
        paragraphs: [
          "पूरी तरह खाली बर्थ आसान मामला है। लोग उन बर्थ को छोड़ देते हैं जो आगे के स्टेशनों के बीच ही बुकी हैं और आपके हिस्से पर खाली हैं। मैप दोनों दिखाता है। बुकिंग पेज पर Regret आने पर भी आपके सफर के लिए कन्फर्म बर्थ मिल सकती है।",
        ],
      },
    ],
    faqs: [
      {
        q: "चार्ट वेकेंसी कब दिखती है?",
        a: "पहला चार्ट आमतौर पर प्रस्थान से करीब 8 से 10 घंटे पहले बनता है। 14:00 से पहले छूटने वाली ट्रेनों का पहला चार्ट अक्सर पिछली शाम 21:00 IST पर बनता है। दूसरा चार्ट प्रस्थान के करीब बनता है। उससे पहले मैप खाली रहता है।",
      },
      {
        q: "चार्ट बनने के बाद खाली बर्थ बुक हो सकती है?",
        a: "हां। चार्ट के बाद खाली बर्थ current availability टिकट के रूप में बिकती हैं, असली कोच और बर्थ नंबर के साथ। यह विंडो प्रस्थान से करीब 30 मिनट पहले तक खुली रहती है।",
      },
      {
        q: "S1, B2 या A1 का क्या मतलब है?",
        a: "अक्षर क्लास है और नंबर उस क्लास का क्रम। S स्लीपर, B एसी 3-टियर, A एसी 2-टियर, H एसी फर्स्ट, C चेयर कार। B2 उस क्लास का दूसरा एसी 3-टियर कोच है।",
      },
      {
        q: "WL टिकट और चार्ट वेकेंसी में क्या फर्क है?",
        a: "WL का मतलब है बर्थ अभी कन्फर्म नहीं है। चार्ट के समय भी WL रहने पर ई-टिकट अपने आप कैंसिल होता है। चार्ट वेकेंसी चार्ट के बाद बची खाली बर्थ है, जो CURR_AVBL के रूप में तुरंत कन्फर्म बुक होती है।",
      },
    ],
    relatedLabel: "ये भी देखें",
    related: [
      { href: "/chart-times", label: "चार्ट तैयार होने का समय" },
      { href: "/pnr-status", label: "PNR स्टेटस" },
      { href: "/routes", label: "शहर से शहर ट्रेन रूट" },
      { href: "/chart-vacancy", label: "Chart vacancy in English" },
      { href: "/", label: "Smart Seats" },
    ],
  },
};
