// Rename this file to config.js and fill in your required values


var config = {};
config.team = YOUR_TEAM_ID_HERE;
config.token = "YOUR_FOOTBALL_API_TOKEN_HERE";

config.weather_api_key = "YOUR_WEATHER_API_KEY_HERE";
config.weather_location = "0.0000,0.0000"; //replace values with your latitude and longitude

config.alpha_vantage_key = "YOUR_ALPHA_VANTAGE_KEY_HERE";
// Up to 5 symbols (Alpha Vantage format, e.g. "AAPL", "MSFT", "7203.T")
config.stocks = ["NVDA", "SONY", "NTDOY", "SGAMY", "CCOEY"];


module.exports = config;