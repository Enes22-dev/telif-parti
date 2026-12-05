"use client";
import {createContext,useContext,type ReactNode} from "react";
const PublicSiteContext=createContext("http://127.0.0.1:3000");
export function PublicSiteProvider({origin,children}:{origin:string;children:ReactNode}){return <PublicSiteContext.Provider value={origin}>{children}</PublicSiteContext.Provider>;}
export function usePublicSiteOrigin(){return useContext(PublicSiteContext);}
