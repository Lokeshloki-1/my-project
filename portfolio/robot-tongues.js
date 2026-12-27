/* The languages the assistants speak and hear: which one a text is in, and which one you ask for ("speak in Hindi").
   code: [what the browser calls it, its names as you may say them, how Lucy greets in it] */
(() => {
  const ALL = {
    en: ["en-IN", "english|englis|inglish|ingl[eé]s|ingl[eê]s|anglais|englisch|inglese|இங்கிலீஷ்|இங்கிலிஷ்|இங்லீஷ்|இங்லிஷ்|ஆங்கில|इंग्लिश|अंग्रेज़?ी|ఇంగ్లీష్|ఇంగ్లిష్|ഇംഗ്ലീഷ്|ಇಂಗ್ಲಿಷ್|ಇಂಗ್ಲೀಷ್|ইংরেজি|ইংলিশ|английск|英語|英语|영어|الإنجليزية|انگریزی", "Hi, I'm Lucy. We have AI software for every part of a business. Tell me about your business, and I will suggest what fits. Or say, show me the software."],
    ta: ["ta-IN", "tamil|tamizh|thamizh|தமிழ்|தமிழ|तमिल|తమిళ|തമിഴ്|ತಮಿಳು|তামিল", "ஹாய்! நான் தான் லூசி. நம்மகிட்ட பிசினஸுக்கான ஏஐ சாஃப்ட்வேர்ஸ் இருக்கு. உங்க பிசினஸ் என்னன்னு சொல்லுங்க, எது வேணும், எப்படி ஒர்க் ஆகும்னு நான் சொல்றேன். இல்லன்னா, சாஃப்ட்வேர் காட்டுன்னு சொல்லுங்க."],
    hi: ["hi-IN", "hindi|ஹிந்தி|இந்தி|हिंदी|हिन्दी|హిందీ|ഹിന്ദി|ಹಿಂದಿ|হিন্দি", "नमस्ते! मैं लूसी हूँ। हमारे पास बिज़नेस के लिए एआई सॉफ्टवेयर हैं। अपना बिज़नेस बताइए, मैं सही वाला सुझाऊँगी।"],
    te: ["te-IN", "telugu|telegu|தெலுங்கு|तेलुगु|तेलुगू|తెలుగు|തെലുങ്ക്|ತೆಲುಗು", "హాయ్! నేను లూసీని. మా దగ్గర బిజినెస్ కోసం ఏఐ సాఫ్ట్‌వేర్లు ఉన్నాయి. మీ బిజినెస్ గురించి చెప్పండి, సరిపోయేది నేను చెప్తాను."],
    ml: ["ml-IN", "malayalam|மலையாளம்|மலையாள|मलयालम|మలయాళం|മലയാളം|ಮಲಯಾಳಂ", "ഹായ്! ഞാൻ ലൂസി. ബിസിനസിനുള്ള എഐ സോഫ്റ്റ്‌വെയറുകൾ ഞങ്ങളുടെ കയ്യിലുണ്ട്. നിങ്ങളുടെ ബിസിനസ് എന്താണെന്ന് പറയൂ, പറ്റിയത് ഞാൻ പറഞ്ഞുതരാം."],
    kn: ["kn-IN", "kannada|கன்னடம்|கன்னட|कन्नड़|కన్నడ|കന്നഡ|ಕನ್ನಡ", "ಹಾಯ್! ನಾನು ಲೂಸಿ. ನಮ್ಮ ಹತ್ತಿರ ಬಿಸಿನೆಸ್‌ಗೆ ಎಐ ಸಾಫ್ಟ್‌ವೇರ್‌ಗಳಿವೆ. ನಿಮ್ಮ ಬಿಸಿನೆಸ್ ಬಗ್ಗೆ ಹೇಳಿ, ಸರಿಯಾದದ್ದನ್ನು ನಾನು ಹೇಳ್ತೀನಿ."],
    bn: ["bn-IN", "bengali|bangla|பெங்காலி|बंगाली|বাংলা", "হাই! আমি লুসি। আমাদের কাছে ব্যবসার জন্য এআই সফটওয়্যার আছে। আপনার ব্যবসার কথা বলুন, কোনটা মানাবে আমি বলে দেব।"],
    mr: ["mr-IN", "marathi|மராத்தி|मराठी"], gu: ["gu-IN", "gujarati|குஜராத்தி|गुजराती|ગુજરાતી"], pa: ["pa-IN", "punjabi|panjabi|பஞ்சாபி|पंजाबी|ਪੰਜਾਬੀ"], or: ["or-IN", "odia|oriya|ଓଡ଼ିଆ"],
    ur: ["ur-PK", "urdu|உருது|उर्दू|اردو"], ne: ["ne-NP", "nepali|नेपाली"], si: ["si-LK", "sinhala|sinhalese|සිංහල"],
    ar: ["ar-SA", "arabic|அரபி|अरबी|العربية|عربي"], fa: ["fa-IR", "persian|farsi|فارسی"], he: ["he-IL", "hebrew|עברית"],
    es: ["es-ES", "spanish|ஸ்பானிஷ்|स्पेनिश|espa[nñ]ol"], fr: ["fr-FR", "french|ஃப்ரெஞ்ச்|பிரெஞ்சு|फ्रेंच|fran[cç]ais"], de: ["de-DE", "german|ஜெர்மன்|जर्मन|deutsch"], it: ["it-IT", "italian|italiano"], pt: ["pt-BR", "portuguese|portugu[eê]s"],
    nl: ["nl-NL", "dutch|nederlands"], pl: ["pl-PL", "polish|polski"], tr: ["tr-TR", "turkish|t[uü]rk[cç]e"], id: ["id-ID", "indonesian|bahasa"], vi: ["vi-VN", "vietnamese|tiếng việt"], sv: ["sv-SE", "swedish|svenska"],
    ru: ["ru-RU", "russian|ரஷ்யன்|रूसी|русск"], uk: ["uk-UA", "ukrainian|українськ"], el: ["el-GR", "greek|ελληνικ"], th: ["th-TH", "thai|ไทย"],
    ja: ["ja-JP", "japanese|ஜப்பானிஷ்|ஜாப்பனீஸ்|ஜப்பான்|जापानी|日本語"], ko: ["ko-KR", "korean|கொரியன்|कोरियन|한국어"], zh: ["zh-CN", "chinese|mandarin|சைனீஸ்|चीनी|中文|汉语|普通话"],
  };
  // letters that belong to one language (or to a few, told apart by what only one of them has)
  const LETTERS = [
    [/[\u0B80-\u0BFF]/g, () => "ta"], [/[\u0C00-\u0C7F]/g, () => "te"], [/[\u0D00-\u0D7F]/g, () => "ml"], [/[\u0C80-\u0CFF]/g, () => "kn"], [/[\u0980-\u09FF]/g, () => "bn"], [/[\u0A80-\u0AFF]/g, () => "gu"], [/[\u0A00-\u0A7F]/g, () => "pa"], [/[\u0B00-\u0B7F]/g, () => "or"], [/[\u0D80-\u0DFF]/g, () => "si"],
    [/[\u0900-\u097F]/g, (t) => /ळ|(^|\s)(आहे|आहेत|नाही|मी|काय|तुम्ही|आणि|मला)(?=[\s।.,?!]|$)/.test(t) ? "mr" : /(^|\s)(छ|छन्|हो|छु|तपाईं|मलाई|गर्नुहोस्)(?=[\s।.,?!]|$)/.test(t) && !/(^|\s)(है|हैं|हूँ|हो सकता)/.test(t) ? "ne" : "hi"],
    [/[\u0600-\u06FF]/g, (t) => /[ٹڈڑںےہ]/.test(t) ? "ur" : /[پچژگکی]/.test(t) ? "fa" : "ar"], [/[\u0590-\u05FF]/g, () => "he"], [/[\u0400-\u04FF]/g, (t) => /[їєіґ]/i.test(t) ? "uk" : "ru"], [/[\u0370-\u03FF]/g, () => "el"], [/[\u0E00-\u0E7F]/g, () => "th"],
    [/[\uAC00-\uD7AF]/g, () => "ko"], [/[\u3040-\u30FF\u4E00-\u9FFF]/g, (t) => /[\u3040-\u30FF]/.test(t) ? "ja" : "zh"],
  ];
  // plain letters: the small words and marks of each; English unless another clearly fits better
  const WORDS = {
    en: "the is are you i to and of it that what how can my me do in a for not have was with this your hi hello yes no", es: "el la los las es está que de y en un una por para no con mi yo tú cómo qué hola gracias sí pero muy eres estoy puedo te se", fr: "le la les est et je tu vous il que de des un une pour pas dans mon ma avec bonjour merci oui comment suis êtes ça c'est qui",
    de: "der die das ist und ich du sie nicht ein eine zu mit wie was mir mein hallo danke ja nein bin sind für kann auf es", it: "il lo la gli è e che di un una per non con mi io tu come ciao grazie sì sono sei cosa posso del", pt: "o os as é e que de um uma para não com eu você como olá obrigado obrigada sim está estou posso meu muito",
    nl: "de het een is en ik je jij niet van met wat hoe mijn hallo dank ja nee ben zijn voor kan", pl: "jest i nie to się w na jak co ja ty cześć dziękuję tak mogę dla czy", tr: "bir ve bu ne ben sen için merhaba teşekkürler evet hayır nasıl çok değil var mı", id: "yang dan di ini itu saya kamu anda tidak apa bagaimana halo terima kasih ya bisa untuk ada", vi: "là và có không tôi bạn của gì xin chào cảm ơn được cho một này", sv: "är och jag du inte det en ett att hur vad hej tack ja nej på för med som",
  }, SETS = Object.entries(WORDS).map(([k, w]) => [k, new Set(w.split(" "))]);
  function tongue(text) {
    let best = null, most = 0; for (const [re, name] of LETTERS) { const n = (text.match(re) || []).length; if (n > most) { most = n; best = name; } }
    const plain = (text.match(/[a-zà-ɏạ-ỹ]/gi) || []).length; if (most && most * 2 >= plain) return best(text);      // an English word in it does not count
    const words = text.toLowerCase().split(/[^\p{L}\p{M}'']+/u).filter(Boolean), score = SETS.map(([k, s]) => [k, words.filter((w) => s.has(w)).length]).sort((a, b) => b[1] - a[1] || (a[0] === "en" ? -1 : 1)), en = score.find(([k]) => k === "en")[1];
    return score[0][1] >= 2 && score[0][1] > en ? score[0][0] : "en";
  }
  const NAMES = Object.entries(ALL).map(([k, v]) => [k, new RegExp(`(^|[^a-z])(?:${v[1]})`, "i")]);
  const SPEAK = /\b(speak|talk|answer|reply|respond|chat|switch|change|continue|pes[ua]|pesunga|pesanum|bol[oa]?|baat|matlad\w*|habla|parle[rz]?|sprich|parla|fala|change)\b|பேச|பேசு|மாத்து|மாற்று|சொல்லு|बोल|बात कर|మాట్లాడ|സംസാരി|ಮಾತನಾಡ|ಮಾತಾಡ|বল|কথা|говори|話して|说|말해|تحدث|تكلم/i, ABOUT = /^(what|how|who|why|when|where|which|do|does|did|is|are|tell|i|he|she|they|people)\b|என்ன(?=\s|$)|எப்படி|\b(translate|mean|learn|about)\b/i;
  // the language you ask for, or ""; "how do you say it in French" and "do you speak French" ask for none
  function wanted(q) {
    const t = q.replace(/[.,!?'"।。！？]/g, " ").replace(/\s+/g, " ").trim(), found = NAMES.filter(([, re]) => re.test(t)).map(([k]) => k); if (!found.length || t.split(" ").length > 9) return "";
    const alone = t.split(" ").length <= 2 && !ABOUT.test(t) && /^(in |please )?\S+( please)?$/i.test(t); if (!alone && (!SPEAK.test(t) || ABOUT.test(t))) return "";
    return found.length > 1 ? found.map((k) => [k, t.search(NAMES.find(([n]) => n === k)[1])]).sort((a, b) => b[1] - a[1])[0][0] : found[0];      // "from English to Hindi": the last one
  }
  const names = (q) => NAMES.some(([, re]) => re.test(q));
  window.TONGUES = { tongue, wanted, names, tag: (k) => (ALL[k] || ALL.en)[0], hello: (k) => (ALL[k] || ALL.en)[2] || ALL.en[2] };
})();
