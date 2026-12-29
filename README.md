<a name="readme-top"></a>

# Recipe Drawer

Open it here: <https://bell-kevin.github.io/recipe-drawer/>

A drawer for your recipes, on your own phone. Photograph a recipe card or a cookbook page, find it again by any word on it, and cook from it step by step.

It runs in the browser on any phone, tablet or computer. There's nothing to install, no account, no ads and no tracking, and it's free and open source.

<p>
  <img src="screenshots/home.png" width="24%" alt="The drawer, with a card for each recipe">
  <img src="screenshots/compare.png" width="24%" alt="Fractions read from a photo, each shown under the piece of the photo it came from">
  <img src="screenshots/recipe.png" width="24%" alt="A recipe as a ruled card, with a batch size to choose">
  <img src="screenshots/cook.png" width="24%" alt="One step in large type, with a timer running">
</p>

## What it does

- **Photos of recipes:** take a picture of a card, a page or a clipping, front and back. The words are read into a name, ingredients and steps, and the photo stays with them. For a photo that can't be read, the photo itself is the recipe.
- **Finding:** search by name or by what's in the fridge ("chicken lemon"), or narrow it down to favorites, a kind of dish, or 30 minutes or less.
- **Cooking:** one step at a time in large type, with the ingredients that step needs. The screen stays on, and a time in a step is a timer you can tap.
- **Batch size:** half, double or triple, with the amounts written the way a cook would: half of 1½ cups is ¾ cup.
- **Shopping list:** send a recipe's ingredients to it. The same thing from two recipes becomes one line.
- **Pasting:** copy a recipe from a website or a message, and it's sorted into its parts without the story around it.
- **Sharing:** send one recipe as a link. Whoever gets it can save it in a drawer of their own.
- **Printing:** a recipe prints on a page without the buttons.

## Where the recipes are

On your device, in the browser you use, and nowhere else. Nothing you add is sent to anyone, and photos are read on the device too.

That also means nobody can get them back for you. **Clearing the browser's data for this site deletes them**, so save a backup now and then: it's one zip file with every recipe and photo, and it holds each recipe as plain text as well, so it can be read without this site. Opening that file brings everything back, also on another phone.

Two phones don't keep each other up to date by themselves. That would need an account and a server.

After the first visit it opens with no signal.

## How well it reads photos

The first time, it downloads its reader, about 26 MB, and asks before it does. A photo then takes a few seconds.

- **Typed and printed recipes** read well: 90 to 100 of 100 words came out right in photos taken at a slight angle, with a shadow across them. A blurry photo reads worse.
- **Neat handwriting** does nearly as well.
- **Old cursive** mostly doesn't work, with fewer than half of the words right. The site says so and suggests keeping the photo as the recipe.
- **Fractions** are the hard part, because ¼ and ½ are tiny. Each one gets a second look at its top and bottom, and you're shown every fraction beside the piece of the photo it came from before anything is saved.

These numbers come from scans of real recipe cards and pages made for the test, bent and shaded by a program to look like phone photos.

## Running it yourself

You need Node.js 22.18 or newer.

```bash
npm ci          # install exactly what package-lock.json lists
npm run dev     # start a local server with live reload
npm test        # run the tests of the amounts, the reader and the backup
npm run build   # type check, then build the site into dist/
```

After a build, `npm run test:browser` uses the site in Chrome's and Safari's engines at phone and desktop sizes. It needs `npx playwright install` once. Every pull request does the same. Every push to `main` runs the tests and publishes the site to GitHub Pages.

### How the code is laid out

- `src/core`: the rules, with no browser code. `amounts.ts` scales and writes amounts, `parse.ts` sorts lines into a recipe, `backup.ts` and `zip.ts` make and open backups, `link.ts` puts a recipe in a link.
- `src/reader`: reading photos. `read.ts` finds and reads the lines and takes the second look at fractions, `layout.ts` puts them in order, `worker.ts` keeps it off the page's own thread. The [models](src/reader/models) are in there too.
- `src/store`: the drawer in the browser's database, and the photos.
- `src/screens` and `src/ui`: one file per screen, and the parts they share.
- `src/sw.js`: the offline copy. The build fills in its file list.
- `tests` and `browser-tests`: the rules with Node's own test runner, and the site in real browsers.

Built with React, TypeScript, Vite and ONNX Runtime Web. [Credits and licenses](public/credits.txt).

This repository was called mealApp and held a React Native app from a course, with sample meals. It's still in the history, before version 2.0.

## Contributing

Bug reports and pull requests are welcome. A photo that reads badly is especially useful, if it's yours to share. Please run `npm run lint`, `npm test` and `npm run build` before you open a pull request.

## License

Recipe Drawer is free software: you can redistribute it and change it under the terms of the [GNU Affero General Public License](LICENSE), version 3. It comes with no warranty. If you run a changed version as a website, the license asks you to offer its source code to the people who use it.

== We're Using GitHub Under Protest ==

This project is currently hosted on GitHub.  This is not ideal; GitHub is a
proprietary, trade-secret system that is not Free and Open Source Software
(FOSS).  We are deeply concerned about using a proprietary system like GitHub
to develop our FOSS project. I have a [website](https://bell-kevin.github.io/) where the
project contributors are actively discussing how we can move away from GitHub
in the long term.  We urge you to read about the [Give up GitHub](https://GiveUpGitHub.org) campaign 
from [the Software Freedom Conservancy](https://sfconservancy.org) to understand some of the reasons why GitHub is not 
a good place to host FOSS projects.

If you are a contributor who personally has already quit using GitHub, please
email me at **bellKevin@pm.me** for how to send us contributions without
using GitHub directly.

Any use of this project's code by GitHub Copilot, past or present, is done
without our permission.  We do not consent to GitHub's use of this project's
code in Copilot.

![Logo of the GiveUpGitHub campaign](https://sfconservancy.org/img/GiveUpGitHub.png)

<p align="right">(<a href="#readme-top">back to top</a>)</p>
