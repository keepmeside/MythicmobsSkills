/**
 * Input validation for generation requests
 */

const Joi = require('joi');

const generationSchema = Joi.object({
  mode: Joi.string().valid('auto', 'skill', 'mob', 'both').default('auto'),
  freeform: Joi.string().max(2000).allow('', null),
  
  // Skill fields
  skill_name: Joi.string().max(100).allow('', null),
  conditions_input: Joi.string().max(1000).allow('', null),
  mechanic_input: Joi.string().max(2000).allow('', null),
  effect_input: Joi.string().max(2000).allow('', null),
  damage_input: Joi.string().max(1000).allow('', null),
  cooldown: Joi.string().max(50).default('0'),
  range: Joi.string().max(50).default('0'),
  target: Joi.string().max(100).allow('', null),
  repeat: Joi.string().max(100).allow('', null),
  
  // Mob fields
  mob_name: Joi.string().max(100).allow('', null),
  mob_type: Joi.string().max(50).allow('', null),
  mob_display: Joi.string().max(200).allow('', null),
  mob_health: Joi.string().max(50).allow('', null),
  mob_damage: Joi.string().max(50).allow('', null),
  mob_ai: Joi.string().max(500).allow('', null),
  mob_options: Joi.string().max(2000).allow('', null),
  
  // Quality mode
  qualityMode: Joi.string().valid('fast', 'balanced', 'quality').default('balanced'),

  // Advanced generation options
  mythic_version: Joi.string().valid('5.x', '4.x').default('5.x'),
  generation_mode: Joi.string().valid('Standard', 'Strict', 'Creative').default('Standard'),
  target_type: Joi.string().max(50).allow('', null),
  
  // RAG configuration
  rag: Joi.object({
    topK: Joi.number().integer().min(1).max(20).default(8),
    maxCharsPerDoc: Joi.number().integer().min(100).max(5000).default(1100),
    maxTotalChars: Joi.number().integer().min(1000).max(20000).default(7000),
    refreshWiki: Joi.boolean().default(false)
  }).default()
}).unknown(true); // Allow unknown fields but strip them out

function validateGenerationInput(req, res, next) {
  const { error, value } = generationSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true
  });
  
  if (error) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid input data',
      details: error.details.map(d => ({
        field: d.path.join('.'),
        message: d.message
      }))
    });
  }
  
  req.validatedBody = value;
  next();
}

module.exports = { validateGenerationInput, generationSchema };




