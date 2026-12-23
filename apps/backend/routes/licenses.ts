import { defineHandler } from 'void'
import { licenses } from '../../../src/licenses'

export const GET = defineHandler((c) => c.text(licenses(c.req.url)))
