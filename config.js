// Where the page reads its people from. No member details belong in this repository.
window.NETWORK = {
  // Published CSV links from the Google Sheet: the starting list, then the form answers.
  sources: [
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vT73c-nVhvNbHI1kD858MPYzE9ZSWgJi3jWMT5Ys5Ea6gZId9oiyKxnsU2ACPDGpqQFneuxacUl5Lot/pub?single=true&output=csv&gid=768482488",
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vT73c-nVhvNbHI1kD858MPYzE9ZSWgJi3jWMT5Ys5Ea6gZId9oiyKxnsU2ACPDGpqQFneuxacUl5Lot/pub?single=true&output=csv&gid=1710714456"
  ],
  // Where the page's own form saves: the script inside the Google Sheet (see sheet-script.gs).
  save: "https://script.google.com/macros/s/AKfycbyOZyCOlj116iuuorrYtp6zgxrYTyIzMcikjWS-Jg_3iW9fcz_O8iHkluXEXkp4CKoX/exec",
  // The Google Form and the id of each of its questions, for when saving from the page doesn't work.
  form: "https://docs.google.com/forms/d/e/1FAIpQLSdO2rnL3WGuFeX0aX-V88lhS3DVdLfAJYGFxmabWKEvFgcrJw/viewform",
  fields: {
    "name": "763456292",
    "now": "232506624",
    "field": "903098518",
    "school": "922565800",
    "grad": "1986420816",
    "company": "244752735",
    "past": "408012903",
    "city": "2088436434",
    "help": "1595202310",
    "want": "812469886",
    "linkedin": "515666090",
    "whatsapp": "408674020"
  }
};
