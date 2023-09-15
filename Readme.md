# 3dviewer.xyz app

App for viewing 3d models in the browser and natively using [threepipe](https://threepipe.org) and [tauri](https://tauri.app).

## Development

Clone the repository locally or open it in github codespaces.

## Running

First install the dependencies:
```bash
npm install
```

To run the project in development mode:
```bash
npm run dev
```
Then navigate to [http://localhost:5173/](http://localhost:5173/) in a web browser to see the default model in a viewer.

Change the link to the 3d model file in `main.ts` and save to see the new model.

Any local models can be added to the `public` directory and loaded using relative paths.

To build the project for production:
```bash
npm run build
```

To preview the production build, run 
```bash
npm run preview
```
And navigate to [http://localhost:4173/](http://localhost:4173/) in a web browser to see the default model in a viewer.


## More info

Check out https://threepipe.org for documentation and examples.

Check out vite docs for more info on configuring the bundler: https://vitejs.dev/guide/
