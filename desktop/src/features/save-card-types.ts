// codegraph: feature save-card-types uses card-types
import { writeCardTypes, type CardType } from '../modules/card-types/index.js' // codegraph: wire keeps the card types

/** Keeps the types of card a person has saved. A card already drawn keeps its
 *  own look, so forgetting a type changes no drawing. */
export const saveCardTypes = async (types: CardType[]): Promise<void> => writeCardTypes(types)
