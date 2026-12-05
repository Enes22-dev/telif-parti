import {currentPanelAccount} from '../../../../lib/setup-service';
export async function GET(){const account=await currentPanelAccount(false);return new Response(null,{status:account?204:401,headers:{'Cache-Control':'private, no-store'}});}
