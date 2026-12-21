/* ------------------------------------------------------------------
   EDIT THIS FILE to make the portfolio yours.
   Everything on the page and every answer the AI clone gives comes
   from here.
------------------------------------------------------------------- */
window.PROFILE = {
  name: "Lokesh",
  role: "Full-Stack Developer",
  location: "Tamil Nadu, India",
  bio: "Full-stack developer building business software: ERPs, payments, inventory and the systems that keep real companies running.",
  statement: "I build software businesses run on: the data, the logic, and the interface. Built with AI, finished by hand.",
  email: "hello@example.com",           // <- your email
  resume: "#",                          // <- link to your resume PDF
  deck: "#work",
  github: "https://github.com/Lokeshloki-1",
  linkedin: "#",
  stack: ["React", "Django", "PostgreSQL", "Docker", "Python", "JavaScript", "REST APIs", "Razorpay", "Vite", "Caddy"],

  work: [
    {
      title: "Hazpo ERP",
      year: "2026",
      kind: "Product / Full-stack",
      desc: "An ERP for companies, employees, customers, products, sales orders, invoices and DDP export shipments. Django REST + PostgreSQL behind a React 19 front end.",
      tags: ["Django", "React", "PostgreSQL", "JWT"],
      link: "https://github.com/Lokeshloki-1/my-project",
    },
    {
      title: "UPI QR collections",
      year: "2026",
      kind: "Payments",
      desc: "One click on an unpaid invoice shows a one-time UPI QR for the balance. When Razorpay confirms it, the payment and UTR are recorded and the invoice turns Paid.",
      tags: ["Razorpay", "Webhooks", "UPI"],
    },
    {
      title: "Stock & inventory",
      year: "2026",
      kind: "Systems",
      desc: "Multi-warehouse stock with receive, issue, adjust and transfer. Orders take stock automatically, rows are locked, and Postgres refuses anything below zero.",
      tags: ["Row locking", "Ledger", "Constraints"],
    },
    {
      title: "Production deploy",
      year: "2026",
      kind: "DevOps",
      desc: "Docker images for API and front end, HTTPS through Caddy, scheduled database backups and a CI that runs the Django tests on PostgreSQL.",
      tags: ["Docker", "Caddy", "CI"],
    },
  ],

  lab: [
    { title: "This site's AI clone", desc: "A face that answers questions about me, out loud, from a local knowledge base." },
    { title: "Invoice PDF engine", desc: "GST tax invoices with HSN codes, Indian number format and amount in words." },
    { title: "DDP landed-cost calculator", desc: "CIF, duty, import VAT and margin for every export shipment." },
  ],

  about: "I like the unglamorous parts of software: the invariant that stops stock going negative, the payment that records itself, the report that adds up. I design the database first, keep the server as the source of truth, and make the interface calm enough that people stop noticing it.",

  stats: [
    { n: 9, label: "ERP modules shipped" },
    { n: 4, label: "Payment methods" },
    { n: 100, suffix: "%", label: "Server-side totals" },
  ],

  timeline: [
    { year: "2026", text: "Hazpo ERP: inventory, invoices, UPI payments and production deploy." },
    { year: "2025", text: "Full-stack projects with Django, React and PostgreSQL." },
    { year: "Before", text: "Learning to build: Python, JavaScript, and a lot of curiosity." },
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

/* The clone's knowledge. `keys` are words or phrases to match,
   `action` (optional) moves the page after answering. */
window.KB = [
  { keys: ["short version", "who are you", "who is", "about you", "introduce", "yourself", "tell me about"],
    answer: "Short version: I'm Lokesh, a full-stack developer from Tamil Nadu. I build business software end to end, from the PostgreSQL schema to the React screens. My main project is Hazpo ERP." },
  { keys: ["tour", "walk me", "guide"],
    answer: "Let's go. I'll take you through the work, the lab, a bit about me, and how to reach me. Sit back.",
    action: "tour" },
  { keys: ["work", "projects", "portfolio", "show me", "case stud", "built"],
    answer: "The main piece is Hazpo ERP: sales orders, invoices with PDF export, UPI QR payments through Razorpay, multi-warehouse inventory and DDP export costing. Scrolling you there now.",
    action: "work" },
  { keys: ["erp", "hazpo"],
    answer: "Hazpo ERP runs companies, employees, customers, products, orders, stock, invoices and export shipments. Django REST Framework and PostgreSQL on the back, React 19 and Vite on the front, JWT for login.",
    action: "work" },
  { keys: ["payment", "razorpay", "upi", "qr"],
    answer: "On any unpaid invoice you can click Collect by UPI QR. The customer scans it with any UPI app, Razorpay confirms it, and the payment is recorded with its UTR automatically." },
  { keys: ["inventory", "stock", "warehouse"],
    answer: "Stock lives per product per warehouse. Every change is a permanent movement record, rows are locked while stock changes, and PostgreSQL itself refuses negative stock, so two people can't sell the last item." },
  { keys: ["how he works", "how do you work", "process", "approach", "workflow"],
    answer: "Database first. I decide what must always be true, enforce it in the schema, keep the server as the source of truth for money, then build the interface on top. Small commits, tests on real PostgreSQL." },
  { keys: ["stack", "tech", "skills", "languages", "tools", "framework"],
    answer: "Python and Django REST Framework, PostgreSQL, React with Vite, Docker, Caddy for HTTPS, and Razorpay for payments. Comfortable across the whole path from database to deploy." },
  { keys: ["ai", "claude", "gpt", "artificial"],
    answer: "I use AI as a fast pair programmer: drafting, exploring, reviewing. But I read every line and finish it by hand. This clone you're talking to is part of that experiment." },
  { keys: ["why", "design", "motivat", "passion"],
    answer: "Because good software disappears. When the invoice is right and the stock adds up, people stop thinking about the tool and get on with their work. That's the goal." },
  { keys: ["next", "future", "plan", "learning"],
    answer: "Next: deeper reports and dashboards in the ERP, more payment flows, and bringing AI assistants into business tools in ways that are actually useful." },
  { keys: ["hire", "hiring", "role", "job", "available", "freelance", "work with"],
    answer: "Yes, I'm open to full-stack roles and freelance builds. The fastest way is email. I'm taking you to the contact section.",
    action: "contact" },
  { keys: ["contact", "email", "reach", "mail", "phone", "touch"],
    answer: "Email is best. You'll find it, along with GitHub, in the contact section. Heading there now.",
    action: "contact" },
  { keys: ["lab", "experiment", "side project"],
    answer: "The lab has smaller pieces: this AI clone, the GST invoice PDF engine, and a DDP landed-cost calculator.",
    action: "lab" },
  { keys: ["resume", "cv"],
    answer: "The resume link is at the top right. Or ask me anything here and I'll give you the highlights." },
  { keys: ["where", "location", "live", "from", "india", "tamil"],
    answer: "I'm based in Tamil Nadu, India, and happy to work remotely with teams anywhere." },
  { keys: ["hi", "hello", "hey", "vanakkam", "yo"],
    answer: "Hi there! I'm Lokesh's AI clone. Ask me about his work, his skills, or whether he's available." },
  { keys: ["thank", "nice", "cool", "awesome", "super"],
    answer: "Thank you! If you liked that, the real Lokesh is one email away." },
];

/* What the clone says every time someone clicks the face. {name} becomes your name. */
window.INTRO = "Hi, this is {name}'s AI clone. I'm a full-stack developer from Tamil Nadu, and I build business software like ERPs, payments and inventory systems. Ask me about my work, my skills, or how to hire me.";

window.FALLBACK = "I don't have an answer for that one yet. Try asking about the work, the stack, how I work, or whether I'm available. Or just email the real me.";
