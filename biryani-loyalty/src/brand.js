// One place for the brand name, programme rules and rewards.
export const BRAND = {
  name: 'Saffron & Leaf',
  club: 'The Dum Club',
  branch: 'Anna Nagar',
}

export const RULES = {
  rupeesPerPoint: 10, // 1 point for every ₹10
  welcomeBonus: 50,
}

export const REWARDS = [
  { pts: 120, name: 'Double ka meetha', desc: 'Our bread pudding with saffron and roasted nuts.' },
  { pts: 250, name: 'Chicken 65 starter', desc: 'A full plate, fried to order.' },
  { pts: 400, name: 'Chicken dum biryani', desc: 'A single handi, with raita and salan.' },
  { pts: 900, name: 'Family handi', desc: 'Serves four. Mutton, chicken or veg.' },
]

export const TIERS = [
  { name: 'Grain', from: 0, perk: 'Points on every order' },
  { name: 'Saffron', from: 500, perk: 'Birthday handi upgrade' },
  { name: 'Copper Handi', from: 2000, perk: '1.5× points, priority parcel pickup' },
]

export const tierFor = (lifetime) => [...TIERS].reverse().find((t) => lifetime >= t.from)
export const pointsFor = (amount) => Math.floor(Number(amount || 0) / RULES.rupeesPerPoint)

export const OFFERS = [
  { img: 'offer-feast', tag: 'Sundays', title: 'Family Feast Sundays', text: 'Order a family handi on a Sunday and every rupee counts twice.', points: '2× points' },
  { img: 'offer-spices', tag: 'Tuesdays', title: 'Whole Spice Tuesday', text: 'Spend ₹400 or more on a Tuesday and we add 50 bonus points.', points: '+50 points' },
  { img: 'offer-parcel', tag: 'Takeaway', title: 'Leaf Parcel Club', text: 'Collect your biryani in our banana-leaf parcel and earn 10% extra.', points: '+10% points' },
]
