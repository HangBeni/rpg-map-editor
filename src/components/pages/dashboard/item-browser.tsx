import MapGrid from './tables/map/grid';
import TokenGrid from './tables/token/grid';

export default function ItemBrowser() {
  return (
    <div className='grid gap-8'>
      <MapGrid />
      <TokenGrid />
    </div>
  );
}
