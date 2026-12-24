// ---------------------------------------------------------------
// EDIT THIS FILE to make the shop yours.
// Names, prices and descriptions below are SAMPLES.
// ---------------------------------------------------------------
export const SHOP = {
  name: 'Nesavu',            // sample shop name ("weaving" in Tamil)
  whatsapp: '',              // your number with country code, digits only, e.g. '919876543210'
}

// Weave settings drive both the live silk and the generated pictures.
// motif: 0 plain, 1 mango butta, 2 gold checks, 3 stripes, 4 madras checks, 5 coins, 6 brocade
const w = (body, second, border, motif, borderW = .2, scale = 1, zari = '#d9a441') =>
  ({ body, second, border, zari, motif, borderW, scale })

export const COLLECTIONS = [
  { id: 'kanchipuram', name: 'Kanchipuram silk', line: 'Heavy silk, contrast borders' },
  { id: 'banarasi', name: 'Banarasi brocade', line: 'Zari worked across the whole body' },
  { id: 'temple', name: 'Temple border', line: 'Rows of points along the edge' },
  { id: 'chettinad', name: 'Chettinad checks', line: 'Bold cotton, made for every day' },
  { id: 'soft', name: 'Soft silk', line: 'Light folds, small motifs' },
  { id: 'tissue', name: 'Gold tissue', line: 'Metallic thread in the weft' },
]

export const SAREES = [
  { id: 'arakku', name: 'Arakku mango', price: 24500, in: 'kanchipuram', card: '#e8b04a', weave: w('#7d0a22', '#a01430', '#0f5b46', 1, .22), note: 'Lac red with mango motifs and a leaf green border.' },
  { id: 'mayil', name: 'Mayil checks', price: 27800, in: 'kanchipuram', card: '#d8447e', weave: w('#04626d', '#0b7f86', '#8d1046', 2, .24), note: 'Peacock teal, gold checks, magenta border.' },
  { id: 'jamun', name: 'Jamun brocade', price: 31200, in: 'banarasi', card: '#e2a24b', weave: w('#4b1463', '#6b2388', '#2a0a3c', 6, .2), note: 'Deep purple with a lattice of zari from end to end.' },
  { id: 'sindoor', name: 'Sindoor brocade', price: 33600, in: 'banarasi', card: '#1f7a72', weave: w('#c01a1a', '#dd3a22', '#7a0b16', 6, .18, 1.25), note: 'Vermilion ground, open brocade, dark red border.' },
  { id: 'manjal', name: 'Manjal temple', price: 21900, in: 'temple', card: '#8b1531', weave: w('#d98a0b', '#eaa521', '#a30f2f', 0, .26), note: 'Turmeric silk with tall red temple points.' },
  { id: 'rani', name: 'Rani temple', price: 22400, in: 'temple', card: '#4aa08c', weave: w('#c30d62', '#e02a7c', '#3c1a6b', 5, .25), note: 'Rani pink, gold coins, violet border.' },
  { id: 'karaikudi', name: 'Karaikudi check', price: 4200, in: 'chettinad', card: '#efc56a', weave: w('#a51c22', '#15213f', '#1a1a2a', 4, .16, 1, '#e2b65a'), note: 'Red and ink checks in crisp cotton.' },
  { id: 'kadal', name: 'Kadal check', price: 3900, in: 'chettinad', card: '#e06a4a', weave: w('#1d4f9c', '#e3a92f', '#b02a24', 4, .16, 1.1, '#e2b65a'), note: 'Sea blue and mustard checks with a brick border.' },
  { id: 'vengayam', name: 'Vengayam soft silk', price: 12800, in: 'soft', card: '#7c1f3f', weave: w('#c8748a', '#dc93a4', '#7b2450', 1, .15, .8), note: 'Onion pink with a scatter of small mangoes.' },
  { id: 'kili', name: 'Kili soft silk', price: 13400, in: 'soft', card: '#c21c5b', weave: w('#5c8f1c', '#77ab2c', '#b8144f', 5, .15, .8), note: 'Parrot green with fine coins and a pink edge.' },
  { id: 'nila', name: 'Nila tissue', price: 18600, in: 'tissue', card: '#4a1a5e', weave: w('#d8c9a2', '#e9dfc0', '#b98a2f', 3, .2, 1, '#c8922e'), note: 'Pale gold tissue with narrow stripes.' },
  { id: 'thangam', name: 'Thangam tissue', price: 19800, in: 'tissue', card: '#0d5a60', weave: w('#b57a22', '#d29a3c', '#5e1021', 1, .22, 1, '#f0ca72'), note: 'Old gold with a wine border.' },
]
export const byId = Object.fromEntries(SAREES.map(s => [s.id, s]))
export const rupees = n => '₹' + n.toLocaleString('en-IN')
