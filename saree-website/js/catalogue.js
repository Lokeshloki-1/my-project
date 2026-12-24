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
  { id: 'maroon', name: 'Maroon and wine', line: 'Deep reds for weddings' },
  { id: 'blue', name: 'Royal blue', line: 'Blue silk with copper zari' },
  { id: 'green', name: 'Temple green', line: 'Green with pink and gold' },
  { id: 'coral', name: 'Coral', line: 'Bright coral with teal' },
  { id: 'turquoise', name: 'Turquoise', line: 'Sea blue with orange' },
  { id: 'purple', name: 'Purple', line: 'Purple with rich borders' },
]

// photo: the model wearing it (1024x1536). wall: the colour behind her in that photo.
// Pictures: img/cut-<id>.webp (her, background removed, 1024x1536), img/soft-<id>.webp (the same, out of focus),
// img/cloth-<id>.webp (the cloth), img/sw-<id>.webp (colour circle) and img/piece-<id>-*.webp (what she wears).
// AT: where she wears the necklace, earrings, blouse and bangles, as [x, y] in her picture.
const AT = { wine: [[478,265],[405,198],[314,374],[390,573]], royal: [[465,260],[403,202],[295,400],[388,560]], emerald: [[459,268],[394,207],[298,378],[386,548]],
  coral: [[463,266],[400,198],[294,376],[392,583]], forest: [[393,252],[330,200],[258,374],[292,546]], turquoise: [[456,262],[398,215],[285,385],[378,575]],
  plum: [[440,262],[383,188],[270,392],[358,572]], navy: [[412,280],[358,192],[262,415],[312,570]], indigo: [[469,268],[404,205],[295,405],[387,575]],
  maroon: [[463,268],[398,207],[294,408],[376,585]], magenta: [[449,280],[398,215],[290,390],[378,575]], rose: [[467,264],[400,215],[303,386],[400,572]],
  violet: [[457,276],[412,232],[288,416],[392,571]], bottle: [[440,262],[427,232],[312,405],[399,567]] }
// The other pieces of a look. SAMPLE names and prices. n: which AT point; zoom: how close the view goes.
export const PIECES = [
  { k: 'saree', name: 'Saree', zoom: 1.06 },
  { k: 'blouse', name: 'Blouse', price: 2200, n: 2, zoom: 2.4 },
  { k: 'neck', name: 'Necklace', price: 12800, n: 0, zoom: 3.2 },
  { k: 'ears', name: 'Earrings', price: 4600, n: 1, zoom: 3.6 },
  { k: 'bangles', name: 'Bangles', price: 6400, n: 3, zoom: 3 },
]
export const lookPrice = s => Math.round((s.price + PIECES.reduce((t, p) => t + (p.price || 0), 0)) * .009) * 100 // ten percent less
const s = (id, name, price, group, wall, weave, note) => ({ id, name, price, in: group, card: wall, weave, note, photo: `img/cut-${id}.webp`, at: AT[id] })

const d = (...a) => ({ ...s(...a), drape: true })

export const SAREES = [
  s('wine', 'Wine and gold butta', 24500, 'maroon', '#6e2440', w('#6d1244', '#8a1c58', '#c98a1c', 1, .24), 'Wine silk, wide gold border and a mustard blouse.'),
  s('royal', 'Royal blue copper', 26800, 'blue', '#1c2a5e', w('#1d1c78', '#2a2a99', '#b86a35', 1, .22, 1, '#e09a5c'), 'Royal blue with copper zari flowers and a copper blouse.'),
  s('emerald', 'Emerald and pink', 27900, 'green', '#14503c', w('#0c4a2c', '#14683e', '#b0145c', 1, .22), 'Emerald body, pink border and gold leaves.'),
  s('coral', 'Coral and teal', 19800, 'coral', '#0f5a62', w('#e23c3a', '#f25a4c', '#0b5c5e', 1, .22), 'Coral silk with a teal and gold border.'),
  s('forest', 'Forest green temple', 25400, 'green', '#2c4a34', w('#0b4a2a', '#125c36', '#a80f56', 1, .24, .8), 'Forest green with small buttas and a heavy pink pallu.'),
  s('turquoise', 'Turquoise and orange', 17600, 'turquoise', '#14808c', w('#0b97a8', '#16b1c0', '#e8650e', 1, .24), 'Turquoise body with silver motifs and an orange border.'),
  s('plum', 'Plum and mustard', 21900, 'purple', '#6a2a44', w('#430a3e', '#5a1454', '#c8890c', 5, .2), 'Plain plum silk with fine dots and a mustard edge.'),
  s('navy', 'Navy and orange', 28600, 'blue', '#152a55', w('#17146a', '#222088', '#c2551c', 1, .2, .8, '#e8935a'), 'Navy silk with leaf buttas and an orange copper border.'),
  s('indigo', 'Indigo peacock', 29500, 'blue', '#22305c', w('#1b1a80', '#2828a0', '#a86238', 1, .22, 1, '#dc9a66'), 'Indigo with copper flowers and a peacock pallu.'),
  s('maroon', 'Maroon brocade', 31200, 'maroon', '#6b1620', w('#5c0c22', '#761430', '#8a6a30', 6, .2, 1.2), 'Maroon silk, dense gold buttas, matching blouse.'),
  s('magenta', 'Magenta and mustard', 33600, 'maroon', '#6e1f42', w('#73104c', '#90185e', '#d09414', 1, .24), 'Magenta body with a mustard panel and gold pallu.'),
  s('rose', 'Coral rose', 18400, 'coral', '#9c3f2a', w('#e84a48', '#f66458', '#0d5f66', 1, .2, .8), 'Soft coral with a teal pallu and gold peacock.'),
  s('violet', 'Violet zari', 30800, 'purple', '#541a26', w('#4a1458', '#602070', '#b0205c', 6, .22, .8), 'Violet brocade with a rose gold border.'),
  s('bottle', 'Bottle green floral', 34500, 'green', '#1d3d34', w('#06382e', '#0b4a3c', '#a88c4c', 6, .2), 'Bottle green with woven flowers and an antique gold border.'),
  // Draped sarees, photographed without a model. design: the pattern on the cloth behind them.
  d('lime', 'Parrot green and pink', 22400, 'green', '#4a5a14', w('#8fae0a', '#a8c414', '#b80a62', 1, .24), 'Lime green silk with a wide pink zari border.'),
  d('olive', 'Olive and purple', 23800, 'green', '#35401a', w('#4c5e0c', '#5e7210', '#66104e', 1, .24), 'Olive body, purple blouse and a gold woven pallu.'),
  d('rani', 'Rani pink and teal', 24900, 'turquoise', '#0e5868', w('#e0045c', '#f41e74', '#0a6478', 1, .24, 1, '#cfd6d8'), 'Rani pink silk with a teal and silver border.'),
  d('mango', 'Mango yellow floral', 21500, 'coral', '#8a5410', w('#e89c0c', '#f4ae24', '#d8607c', 1, .22, 1, '#f4e2b0'), 'Mango yellow with soft pink floral weaving.'),
  d('peacock', 'Peacock blue', 27200, 'blue', '#141c58', w('#08588a', '#0c6ea4', '#2a1070', 1, .24, 1, '#d8a0a8'), 'Peacock blue with a violet and rose gold border.'),
  d('ivory', 'Ivory and red bridal', 32500, 'maroon', '#6a2018', w('#d8c8a4', '#e8dcc0', '#b00c1c', 1, .26), 'Ivory silk with a heavy red bridal border.'),
  d('mint', 'Mint silver', 20600, 'turquoise', '#2c5c58', w('#6cb4ac', '#88c8c0', '#4c8c84', 1, .22, 1, '#e8f0ee'), 'Pale mint with silver zari all over.'),
  d('gold', 'Temple green and gold', 29800, 'green', '#2c3c10', w('#1c5414', '#98900c', '#8c6a10', 1, .24), 'Deep green and gold with a rich woven pallu.'),
  d('pink', 'Baby pink and magenta', 19400, 'coral', '#8a1c50', w('#ec6c94', '#f488a8', '#98045c', 1, .24), 'Baby pink silk with a magenta zari border.'),
  d('parrot', 'Lime and sky blue', 18900, 'turquoise', '#0c6c78', w('#0ca8bc', '#8cc40c', '#70a808', 1, .22, 1, '#e8e890'), 'Sky blue and lime with small silver motifs.'),
]
// every saree has its own pattern on the hanging silk
const DESIGNS = { wine: 1, royal: 7, emerald: 9, coral: 8, forest: 14, turquoise: 11, plum: 12, navy: 5, indigo: 13, maroon: 6, magenta: 10, rose: 16, violet: 18, bottle: 4,
  lime: 17, olive: 3, rani: 15, mango: 24, peacock: 20, ivory: 19, mint: 22, gold: 2, pink: 23, parrot: 21 }
for (const x of SAREES) x.design = DESIGNS[x.id]
export const WORN = SAREES.filter(x => !x.drape) // the ones a model wears
export const byId = Object.fromEntries(SAREES.map(s => [s.id, s]))
export const rupees = n => '₹' + n.toLocaleString('en-IN')
