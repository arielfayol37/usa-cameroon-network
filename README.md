# USA Cameroon Network

A page that shows who's who in the USA Cameroon Network group: https://arielfayol37.github.io/usa-cameroon-network/

The people come from a Google Sheet, so nobody's details are in this repository. "Add yourself" and "Fix my info" save to that Sheet through a small script that lives inside it; `sheet-script.gs` is a copy. If saving fails, the page offers a Google Form that fills the same Sheet. `config.js` holds the links to all three.

Photos are in the Sheet's "Photos" tab. A new one shows on the page straight away; untick its "Show on the page" box to hide it. Without a photo, the page draws the person's initials. To remove someone completely, delete their rows in "Members" and "Form Responses 1" and their row in "Photos". The Sheet is published to the web for the first two tabs only: keep "Photos" out of that list, or photos you have hidden stay public.

The page's address with `#add` on the end opens the form straight away.

After changing `app.js`, `style.css` or `config.js`, raise the `?v=` number in `index.html`, or browsers keep the old copy.
