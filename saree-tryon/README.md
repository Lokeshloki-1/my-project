# Saree Mirror

Stand in front of the camera, tap a saree photo, and see yourself wearing it. That is the whole app.

The picture is made by a real AI image service. If no AI key is set, the app says so. It never shows a fake try-on.

## Run it

You need Python 3.13 and Node 22.

```bash
cd saree-tryon/frontend
npm install
npm run build

cd ../backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then put your AI key in .env
python manage.py runserver
```

Open http://localhost:8000. On a showroom screen, open http://localhost:8000/?kiosk. That goes full screen and clears
the customer's pictures after 2 minutes without a touch.

## AI key (needed)

Put **one** key in `backend/.env`. Both services charge for each picture.

| Service | Setting | Get a key |
|---|---|---|
| Google Gemini | `GEMINI_API_KEY` | https://aistudio.google.com/apikey |
| FASHN | `FASHN_API_KEY` | https://app.fashn.ai → Developer API → API Keys |

`TRYON_DAILY_LIMIT` (300) stops the bill from growing without limit.

## Add your sarees

Copy the saree photos into the `sarees` folder and refresh the page. To show the name and price, add a line for the
photo in `sarees/sarees.csv` (it opens in Excel; save it as CSV UTF-8). The 8 sarees there now are computer-drawn samples; delete them.

Good photos give good results: one saree per photo, flat or hanging, with the border and pallu visible.

## Put it online

`docker build -t saree-mirror . && docker run -p 8000:8000 --env-file backend/.env saree-mirror`

Any host that runs a Dockerfile works. Set the AI key and `DJANGO_ALLOWED_HOSTS` (your website name) there. The website
**must use https**, or phones will not allow the camera. Requests can take over a minute, so the host must allow that.

## Privacy

- The customer ticks a box (18 or older, agrees to send the photo) before the camera starts.
- The server uses the photo in memory only. It is not saved or logged, and there is no database.
- The photo does go to Google or FASHN. Their own privacy terms apply there.

## Tests

`cd backend && DJANGO_DEBUG=true python manage.py test mirror`
