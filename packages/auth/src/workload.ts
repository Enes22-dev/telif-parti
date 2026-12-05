import { RequestRejected } from "./http";
// Bounds expensive public work within one application process. This is not an
// account/IP rate limiter and deliberately has no waiting queue.
export function createWorkloadGate(capacity:number){
  if(!Number.isInteger(capacity)||capacity<1||capacity>16)throw new Error("Invalid workload limit");
  let running=0;
  return async<T>(work:()=>Promise<T>):Promise<T>=>{
    if(running>=capacity)throw new RequestRejected(503);
    running++;
    try{return await work();}finally{running--;}
  };
}

// For bursty, bounded I/O (public images), wait briefly rather than breaking a page
// containing more images than active slots. Expensive parsing/upload gates remain queue-free.
export function createQueuedWorkloadGate(capacity:number,maxWaiting:number,waitMs:number){
 if(!Number.isInteger(capacity)||capacity<1||capacity>16||!Number.isInteger(maxWaiting)||maxWaiting<1||maxWaiting>64||!Number.isInteger(waitMs)||waitMs<1||waitMs>5000)throw new Error('Invalid queued workload limit');
 let running=0;const waiting:{start:()=>void}[]=[];
 return <T>(work:()=>Promise<T>):Promise<T>=>new Promise((resolve,reject)=>{
  const finish=()=>{running--;waiting.shift()?.start();};
  const run=()=>{running++;void Promise.resolve().then(work).then(value=>{finish();resolve(value);},error=>{finish();reject(error);});};
  if(running<capacity){run();return;}
  if(waiting.length>=maxWaiting){reject(new RequestRejected(503));return;}
  const queued={start:()=>{clearTimeout(timer);run();}};
  const timer=setTimeout(()=>{const index=waiting.indexOf(queued);if(index>=0){waiting.splice(index,1);reject(new RequestRejected(503));}},waitMs);
  waiting.push(queued);
 });
}
