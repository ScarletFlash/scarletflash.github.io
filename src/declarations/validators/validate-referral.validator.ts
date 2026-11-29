import { type } from 'arktype';
import { Referral } from '../enums/referral.enum';

export const validateReferral = type.valueOf(Referral);
