# 🌤️ Weather App

A responsive weather dashboard built with HTML, CSS and JavaScript. It shows live weather for any city, starting with Vadodara, Gujarat.

## Features
- Live weather for any city using the Open-Meteo API (no API key needed)
- Current conditions: temperature, feels-like, wind, humidity
- Hourly view with temperature and chance of rain
- UV index, sunrise and sunset, pressure and visibility tiles
- 7-day forecast with temperature range bars
- °C/°F toggle
- Search with validation and clear error messages
- Page colours change with the current weather
- Desktop and mobile layouts, plus dark mode
- Updates itself every 10 minutes

## Built With
- HTML5
- CSS3 (flexbox and CSS variables)
- JavaScript (fetch, async/await, template literals)

## Project Structure
```
weather-app/
├── project/
│   ├── index.html
│   ├── style.css
│   └── script.js
└── README.md
```

## How to Run
1. Click **Code → Download ZIP** and extract it.
2. Open `project/index.html` in your browser (an internet connection is needed).

## How It Works
`script.js` finds the city with the Open-Meteo geocoding API, fetches its forecast, converts the answer into one data object, and renders every card from that object. Temperatures are stored in °C and converted only when displayed.

## Credits
Weather data by [Open-Meteo.com](https://open-meteo.com/).

## Future Improvements
- Use my current location
- Remember the last searched city
- Add air quality information
