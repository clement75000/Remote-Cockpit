import { useFlightAirports } from '../../vatsim';
import { WeatherPage } from '../../weather';

/** Ops › WX: weather of the flight's airports (the active plan, completed by the VATSIM plan). */
export function FlightWeatherPage() {
  return <WeatherPage flight={useFlightAirports()} />;
}
