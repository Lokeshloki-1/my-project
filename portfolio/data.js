/* ------------------------------------------------------------------
   EDIT THIS FILE to make the portfolio yours.
   Everything on the page and everything the AI clone knows comes
   from here. The AI only says about you what is written here.
------------------------------------------------------------------- */
// the opening scene (scroll, and the 3D robot breaks the glass): put false to open the site straight away
if (window.PRELOADER === undefined) window.PRELOADER = true;

window.PROFILE = {
  name: "Mukesh",
  role: "Full-Stack Developer",
  location: "Tamil Nadu, India",
  bio: "Full-stack developer who builds clean, fast web apps, from the database to the last pixel on screen.",
  statement: "I build web apps people enjoy using: simple on the outside, solid on the inside. Built with AI, finished by hand.",
  email: "hello@example.com",           // <- your email
  resume: "#",                          // <- link to your resume PDF
  github: "https://github.com/Lokeshloki-1",
  linkedin: "#",                        // <- your LinkedIn
  stack: ["React", "JavaScript", "Node.js", "Python", "Django", "MongoDB", "PostgreSQL", "HTML & CSS", "Git", "Docker"],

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
  "/his stack",
  "/how he works",
  "/him and AI",
  "/explain React simply",
  "/give me a coding tip",
  "/hiring for a role?",
  "/contact",
];

/* The story that plays as visitors scroll down the page. One line per scene.
   {name} becomes your name. */
window.STORY = [
  "Every idea starts as a single spark.",
  "Then come the questions… and a lot of code.",
  "Piece by piece, the sparks begin to connect.",
  "Into things that people can actually use.",
  "This is a map of how {name} thinks and builds.",
  "And that bright blue one? That's you.",
];

/* Stars around your name at the end of the story. Tapping one asks its question. */
window.NODES = [
  { label: "Skills", q: "What are your skills?" },
  { label: "How I work", q: "How do you work on a project?" },
  { label: "AI", q: "How do you use AI in your work?" },
  { label: "Learning", q: "What are you learning right now?" },
  { label: "Hire me", q: "Are you available for work?" },
  { label: "Contact", q: "How can I contact you?" },
];

/* What the clone says every time someone clicks the face. {name} becomes your name. */
window.INTRO = "Hi, this is {name}'s AI clone. I'm a full-stack developer from Tamil Nadu, and I build web apps with React, Node.js and Python. Ask me anything, type it or just talk to me.";

/* Saved answers: used when real AI isn't available, and as extra facts for the AI.
   `keys` are words to match. */
window.KB = [
  { keys: ["short version", "who are you", "who is", "about you", "introduce", "yourself", "tell me about"],
    answer: "Short version: I'm Mukesh, a full-stack developer from Tamil Nadu. I build web apps end to end, from the database to the interface, mostly with React, Node.js and Python." },
  { keys: ["work", "projects", "portfolio", "show me", "built"],
    answer: "My projects aren't shared on this page yet. Email me and I'll happily walk you through what I've built." },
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
    answer: `Yes, I'm open to full-stack roles and freelance projects. Email me at ${window.PROFILE.email} and I'll get back to you.` },
  { keys: ["contact", "email", "reach", "mail", "phone", "touch"],
    answer: `The best way to reach me is email: ${window.PROFILE.email}. You can also find me on GitHub.` },
  { keys: ["resume", "cv"],
    answer: "The resume link is at the top right. Or just ask me here and I'll give you the highlights." },
  { keys: ["where", "location", "live", "from", "india", "tamil"],
    answer: "I'm based in Tamil Nadu, India, and happy to work remotely with teams anywhere." },
  { keys: ["hi", "hello", "hey", "vanakkam", "yo"],
    answer: "Hi there! I'm Mukesh's AI clone. Ask me anything you like." },
  { keys: ["thank", "nice", "cool", "awesome", "super"],
    answer: "Thank you! If you liked that, the real Mukesh is one email away." },
];

window.FALLBACK = "I can't answer that one right now. Try asking about my skills, how I work, or whether I'm available. Or just email the real me.";
