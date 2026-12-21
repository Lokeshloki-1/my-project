/* ------------------------------------------------------------------
   EDIT THIS FILE to make the portfolio yours.
   Everything on the page and everything the AI clone knows comes
   from here. The projects below are SAMPLES: replace them with
   your own real projects, links and details.
------------------------------------------------------------------- */
window.PROFILE = {
  name: "Lokesh",
  role: "Full-Stack Developer",
  location: "Tamil Nadu, India",
  bio: "Full-stack developer who builds clean, fast web apps, from the database to the last pixel on screen.",
  statement: "I build web apps people enjoy using: simple on the outside, solid on the inside. Built with AI, finished by hand.",
  email: "hello@example.com",           // <- your email
  resume: "#",                          // <- link to your resume PDF
  github: "https://github.com/Lokeshloki-1",
  linkedin: "#",                        // <- your LinkedIn
  stack: ["React", "JavaScript", "Node.js", "Python", "Django", "MongoDB", "PostgreSQL", "HTML & CSS", "Git", "Docker"],

  // SAMPLE projects: replace with your own
  work: [
    {
      title: "ShopEase",
      year: "2026",
      kind: "E-commerce",
      desc: "An online store with product search, cart, wishlist and checkout. Responsive on every screen, with an admin page to add products and track orders.",
      tags: ["React", "Node.js", "MongoDB"],
    },
    {
      title: "TaskFlow",
      year: "2026",
      kind: "Productivity",
      desc: "A task manager with boards, drag-and-drop cards, due dates and reminders. Sign in and your tasks sync across devices.",
      tags: ["React", "Firebase", "Drag & drop"],
    },
    {
      title: "ChatSpace",
      year: "2025",
      kind: "Real-time",
      desc: "A real-time chat app with rooms, typing indicators, online status and image sharing.",
      tags: ["Node.js", "Socket.io", "Express"],
    },
    {
      title: "WeatherNow",
      year: "2025",
      kind: "Web app",
      desc: "A clean weather app with a 7-day forecast, city search and your current location, with backgrounds that change with the weather.",
      tags: ["JavaScript", "Weather API", "CSS"],
    },
  ],

  lab: [
    { title: "This site's AI clone", desc: "A face that answers questions about me, out loud, with real AI." },
    { title: "Expense tracker", desc: "Track daily spending with categories and a monthly chart." },
    { title: "Movie finder", desc: "Search any movie and see ratings, cast and trailers." },
  ],

  about: "I like building things that just work. I start with what the user needs, keep the code simple and readable, and sweat the small details until the app feels calm and fast. I'm always learning, and I use AI to move faster without letting it think for me.",

  timeline: [
    { year: "Now", text: "Building full-stack web apps with React, Node.js and Python." },
    { year: "Earlier", text: "Learned JavaScript and React, then servers, databases and deployment." },
    { year: "Start", text: "Got curious about how websites work, and started building my own." },
  ],
};

/* Chips shown above the ask box */
window.CHIPS = [
  "/the short version",
  "/take a tour",
  "/show me the work",
  "/how he works",
  "/his stack",
  "/him and AI",
  "/what's next",
  "/hiring for a role?",
];

/* What the clone says every time someone clicks the face. {name} becomes your name. */
window.INTRO = "Hi, this is {name}'s AI clone. I'm a full-stack developer from Tamil Nadu, and I build web apps with React, Node.js and Python. Ask me about my projects, my skills, or how to hire me.";

/* Saved answers: used when real AI isn't available, and as extra facts for the AI.
   `keys` are words to match, `action` (optional) scrolls the page after answering. */
window.KB = [
  { keys: ["short version", "who are you", "who is", "about you", "introduce", "yourself", "tell me about"],
    answer: "Short version: I'm Lokesh, a full-stack developer from Tamil Nadu. I build web apps end to end, from the database to the interface, mostly with React, Node.js and Python." },
  { keys: ["tour", "walk me", "guide"],
    answer: "Let's go. I'll take you through my projects, the lab, a bit about me, and how to reach me.",
    action: "tour" },
  { keys: ["work", "projects", "portfolio", "show me", "built"],
    answer: "I've built an e-commerce store, a task manager, a real-time chat app and a weather app. Taking you to the projects now.",
    action: "work" },
  { keys: ["how he works", "how do you work", "process", "approach", "workflow"],
    answer: "I start with what the user needs, sketch the screens, design the data, then build in small steps and test as I go. Simple code, clean interface." },
  { keys: ["stack", "tech", "skills", "languages", "tools", "framework"],
    answer: "React and JavaScript on the front end, Node.js, Python and Django on the back end, MongoDB and PostgreSQL for data, plus Git and Docker." },
  { keys: ["ai", "claude", "gpt", "artificial"],
    answer: "I use AI as a fast pair programmer for drafting and reviewing, but I read every line and finish it by hand. This clone is one of my AI experiments." },
  { keys: ["why", "motivat", "passion"],
    answer: "Because good software makes people's day easier. I love turning an idea into something real that people can actually use." },
  { keys: ["next", "future", "plan", "learning"],
    answer: "Next I want to build bigger products, go deeper into cloud and AI features, and join a team where I can grow fast." },
  { keys: ["hire", "hiring", "role", "job", "available", "freelance", "work with"],
    answer: "Yes, I'm open to full-stack roles and freelance projects. Email is the fastest way. Taking you to the contact section.",
    action: "contact" },
  { keys: ["contact", "email", "reach", "mail", "phone", "touch"],
    answer: "Email is best. You'll find it with my GitHub in the contact section. Heading there now.",
    action: "contact" },
  { keys: ["lab", "experiment", "side project"],
    answer: "The lab has smaller things: this AI clone, an expense tracker and a movie finder.",
    action: "lab" },
  { keys: ["resume", "cv"],
    answer: "The resume link is at the top right. Or just ask me here and I'll give you the highlights." },
  { keys: ["where", "location", "live", "from", "india", "tamil"],
    answer: "I'm based in Tamil Nadu, India, and happy to work remotely with teams anywhere." },
  { keys: ["hi", "hello", "hey", "vanakkam", "yo"],
    answer: "Hi there! I'm Lokesh's AI clone. Ask me about his projects, his skills, or whether he's available." },
  { keys: ["thank", "nice", "cool", "awesome", "super"],
    answer: "Thank you! If you liked that, the real Lokesh is one email away." },
];

window.FALLBACK = "I don't have an answer for that one yet. Try asking about my projects, my skills, how I work, or whether I'm available. Or just email the real me.";
