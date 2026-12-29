import Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),

  DB_TYPE: Joi.string().valid('postgres').default('postgres'),
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_DATABASE: Joi.string().required(),

  JWT_SECRET_KEY: Joi.string().min(8).required(),
  JWT_EXPIRES_IN: Joi.string().default('15m'),
  BCRYPT_ROUNDS: Joi.number().min(10).default(10),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().integer().positive().default(7),

  UPLOAD_DIR: Joi.string().min(1).default('./uploads'),
  MAX_FILE_SIZE: Joi.number()
    .integer()
    .min(1)
    .max(5 * 1024 * 1024)
    .default(5 * 1024 * 1024),
});
