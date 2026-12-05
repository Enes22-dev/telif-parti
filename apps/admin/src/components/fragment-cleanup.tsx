"use client";
import { useEffect } from "react";
export default function FragmentCleanup(){useEffect(()=>{history.replaceState(null,"",window.location.pathname);},[]);return null;}
