import { loadStored, saveStored } from '../../lib/storage'
import { citySchema, type City } from './city'

const STORAGE_KEY = 'ramadan:city'

/** Donne la ville enregistrée, ou `null`. */
export const loadCity = () => loadStored(STORAGE_KEY, citySchema)

/** Donne `false` si l'appareil refuse l'enregistrement. */
export const saveCity = (city: City) => saveStored(STORAGE_KEY, city)
