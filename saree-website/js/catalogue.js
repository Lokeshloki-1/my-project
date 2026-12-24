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
// Pictures are img/photo-<id>.webp (her), img/cloth-<id>.webp (the cloth) and img/sw-<id>.webp (the colour circle).
const s = (id, name, price, group, wall, weave, note) => ({ id, name, price, in: group, card: wall, weave, note, photo: `img/photo-${id}.webp` })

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
]
export const byId = Object.fromEntries(SAREES.map(s => [s.id, s]))
export const rupees = n => '₹' + n.toLocaleString('en-IN')
