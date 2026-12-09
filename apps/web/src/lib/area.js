// The neighbourhood a venue is in, from the postcode in its address:
// "St John's Hill, SW11 1SA" → "Battersea". We store no area, and people
// think in neighbourhoods, not postcodes. The common name for each postcode
// district around South London; anything else shows the district itself
// (e.g. "SE10"), and an address with no postcode shows nothing.

const AREAS = {
  SW2: 'Brixton', SW4: 'Clapham', SW8: 'South Lambeth', SW9: 'Stockwell',
  SW11: 'Battersea', SW12: 'Balham', SW15: 'Putney', SW16: 'Streatham',
  SW17: 'Tooting', SW18: 'Wandsworth', SW19: 'Wimbledon', SW20: 'Raynes Park',
  SW1: 'Westminster', SW3: 'Chelsea', SW5: "Earl's Court", SW6: 'Fulham',
  SW7: 'South Kensington', SW10: 'Chelsea', SW13: 'Barnes', SW14: 'Mortlake',
  SE1: 'Southwark', SE5: 'Camberwell', SE11: 'Kennington', SE15: 'Peckham',
  SE17: 'Walworth', SE21: 'Dulwich', SE22: 'East Dulwich', SE24: 'Herne Hill',
  SE19: 'Crystal Palace', SE23: 'Forest Hill', SE25: 'South Norwood',
  SE26: 'Sydenham', SE27: 'West Norwood', SE4: 'Brockley', SE13: 'Lewisham',
  SE14: 'New Cross', SE16: 'Bermondsey', SE8: 'Deptford', SE10: 'Greenwich',
  CR4: 'Mitcham', CR0: 'Croydon', SM4: 'Morden',
}

// UK postcode: outward code (e.g. SW11), a space, then the inward code (1SA).
const POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}\b/i

export function areaFromAddress(address) {
  const m = POSTCODE.exec(address || '')
  if (!m) return null
  const district = m[1].toUpperCase()
  return AREAS[district] || district
}
