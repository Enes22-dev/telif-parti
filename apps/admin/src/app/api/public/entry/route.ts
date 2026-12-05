import {publicArchive} from '../../../../lib/setup-service';
export const runtime='nodejs';
export const GET=(request:Request)=>publicArchive(request,true);
