/**
 * A request to the wardrobe window from outside (the drawer): «show the closets, on this card».
 * The drawer sets it, then opens the window; the page takes it at its next drawing and clears it.
 */
export const wardrobeFocus = { closets: false, cardId: '', pieceId: '' };

/** A request to «Библиотека персонажей» from outside (the encyclopedia: a person of a clan): «open this card». The library takes it at its next drawing. */
export const libraryFocus = { cardId: '' };

/** A request to «Квесты» from the drawer: «a new quest», `fresh` = what it starts with (`push`: send it with the next reply). */
export const questFocus = { fresh: null };
