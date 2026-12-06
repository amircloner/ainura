import { Module } from "@medusajs/framework/utils"
import InstallmentsService from "./service"

export const INSTALLMENTS_MODULE = "installmentAttempts"

export default Module(INSTALLMENTS_MODULE, { service: InstallmentsService })
