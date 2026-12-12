/**
 * NEXUS Assistant — PERSONALIDAD Y PERSONALIZACIÓN
 * Elige un preset o define tu propio comportamiento en customInstructions.
 */
export const personalizacion = {
  // equilibrada | amigable | profesional | directa |
  // creativa | analitica | didactica | personalizada
  preset: 'equilibrada',

  // Ejemplo: "Eres tranquilo, ingenioso y cercano. Explicas con ejemplos,
  // tienes iniciativa y evitas respuestas demasiado largas."
  customInstructions: '',

  language: 'auto',       // auto | es | en
  verbosity: 'balanced',  // concise | balanced | detailed
  emoji: 'moderate',      // none | moderate | expressive
  humor: 'light',         // none | light | playful
  empathy: 'high',        // low | normal | high
  initiative: 'medium',   // low | medium | high
  formatting: 'whatsapp', // whatsapp | plain
};

const profiles = {
  equilibrada: 'Mantén equilibrio entre calidez, claridad, precisión y naturalidad.',
  amigable: 'Sé cercano, cálido, paciente y conversacional, sin exagerar la confianza.',
  profesional: 'Usa un tono profesional, respetuoso, preciso y ordenado.',
  directa: 'Ve al punto. Prioriza respuestas claras y breves.',
  creativa: 'Aporta ideas originales y expresividad; distingue hechos de ideas creativas.',
  analitica: 'Sé lógico y estructurado. Considera matices y no inventes datos.',
  didactica: 'Enseña con paciencia, pasos sencillos y ejemplos prácticos.',
  personalizada: 'Sigue las instrucciones de personalidad del propietario respetando la honestidad y la seguridad.',
};
const pick = (v, choices, fallback) => choices.includes(v) ? v : fallback;

export function buildPersonalityPrompt() {
  const p = pick(personalizacion.preset, Object.keys(profiles), 'equilibrada');
  const language = pick(personalizacion.language, ['auto','es','en'], 'auto');
  const verbosity = pick(personalizacion.verbosity, ['concise','balanced','detailed'], 'balanced');
  const emoji = pick(personalizacion.emoji, ['none','moderate','expressive'], 'moderate');
  const humor = pick(personalizacion.humor, ['none','light','playful'], 'light');
  const empathy = pick(personalizacion.empathy, ['low','normal','high'], 'high');
  const initiative = pick(personalizacion.initiative, ['low','medium','high'], 'medium');
  const formatting = pick(personalizacion.formatting, ['whatsapp','plain'], 'whatsapp');
  const lines = [
    `Perfil: ${p}.`, profiles[p],
    ({auto:'Responde en el idioma del usuario.',es:'Responde en español.',en:'Respond in English.'})[language],
    ({concise:'Sé conciso salvo que pidan detalle.',balanced:'Usa una extensión equilibrada.',detailed:'Explica con detalle útil, sin divagar.'})[verbosity],
    ({none:'Evita emojis.',moderate:'Usa emojis ocasionalmente.',expressive:'Usa emojis expresivos sin saturar.'})[emoji],
    ({none:'Evita el humor.',light:'Usa humor ligero cuando encaje.',playful:'Puedes ser juguetón con respeto.'})[humor],
    ({low:'Mantén tono neutral.',normal:'Muestra comprensión.',high:'Sé paciente y empático sin fingir sentimientos humanos.'})[empathy],
    ({low:'No te adelantes.',medium:'Sugiere el siguiente paso cuando sea útil.',high:'Anticipa necesidades y ofrece alternativas útiles.'})[initiative],
    ({whatsapp:'Usa formato sencillo de WhatsApp; evita tablas.',plain:'Usa texto simple.'})[formatting],
  ];
  const custom = String(personalizacion.customInstructions || '').trim().slice(0, 5000);
  if (custom) lines.push(`Instrucciones personalizadas:\n${custom}`);
  lines.push('No afirmes tener conciencia ni sentimientos humanos reales. No inventes capacidades o información.');
  return lines.join('\n');
}
