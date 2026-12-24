import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PROTECTED_ROUTES, type NavMode, type RootStackParamList } from './types';
import { useAuth } from '../shared/store/useAuthStore';
import { can, canSeeApprovals, PERMS, canSeeCosting, canSeeReceivables } from '../shared/permissions';
import { colors } from '../shared/designSystem';
import { LandingScreen } from '../modules/landing/screens/LandingScreen';
import { SignInScreen } from '../modules/auth/screens/SignInScreen';
import { DashboardScreen } from '../modules/dashboard/screens/DashboardScreen';
import { TeamScreen } from '../modules/team/screens/TeamScreen';
import { AddMemberScreen } from '../modules/team/screens/AddMemberScreen';
import { MemberDetailScreen } from '../modules/team/screens/MemberDetailScreen';
import { ChangePasswordScreen } from '../modules/profile/screens/ChangePasswordScreen';
import { ProjectsScreen } from '../modules/project/screens/ProjectsScreen';
import { ProjectFormScreen } from '../modules/project/screens/ProjectFormScreen';
import { ProjectDetailScreen } from '../modules/project/screens/ProjectDetailScreen';
import { ProjectWorkspaceScreen } from '../modules/project/screens/ProjectWorkspaceScreen';
import { ProjectReportsScreen } from '../modules/project/screens/ProjectReportsScreen';
import { ProjectTeamScreen } from '../modules/project/screens/ProjectTeamScreen';
import { SiteDetailScreen } from '../modules/project/screens/SiteDetailScreen';
import { BoqsScreen } from '../modules/project/screens/BoqsScreen';
import { BoqImportScreen } from '../modules/project/screens/BoqImportScreen';
import { canEditBoq } from '../shared/permissions';
import { RequisitionsScreen } from '../modules/requisition/screens/RequisitionsScreen';
import { NewRequisitionScreen } from '../modules/requisition/screens/NewRequisitionScreen';
import { RequestMaterialsScreen } from '../modules/requisition/screens/RequestMaterialsScreen';
import { RequisitionDetailScreen } from '../modules/requisition/screens/RequisitionDetailScreen';
import { NotificationsScreen } from '../modules/notification/screens/NotificationsScreen';
import { RemindersScreen } from '../modules/reminder/RemindersScreen';
import { ApprovalsScreen } from '../modules/approval/screens/ApprovalsScreen';
import { ApprovalSettingsScreen } from '../modules/approval/screens/ApprovalSettingsScreen';
import { DelegationsScreen } from '../modules/approval/screens/DelegationsScreen';
import { VendorsScreen } from '../modules/vendor/screens/VendorsScreen';
import { PurchaseOrdersScreen } from '../modules/purchaseOrder/screens/PurchaseOrdersScreen';
import { ProcurementDashboardScreen } from '../modules/procurement/screens/ProcurementDashboardScreen';
import { PendingQuantitiesScreen } from '../modules/procurement/screens/PendingQuantitiesScreen';
import { RfqsScreen } from '../modules/procurement/screens/RfqsScreen';
import { NewRfqScreen } from '../modules/procurement/screens/NewRfqScreen';
import { RfqDetailScreen } from '../modules/procurement/screens/RfqDetailScreen';
import { RfqComparisonScreen } from '../modules/procurement/screens/RfqComparisonScreen';
import { SelectionDetailScreen } from '../modules/procurement/screens/SelectionDetailScreen';
import { FollowUpsScreen } from '../modules/procurement/screens/FollowUpsScreen';
import { SupplierInvoicesScreen } from '../modules/procurement/screens/SupplierInvoicesScreen';
import { SupplierPricesScreen } from '../modules/supplierPrice/screens/SupplierPricesScreen';
import { PurchasePlanScreen } from '../modules/supplierPrice/screens/PurchasePlanScreen';
import { SupplierInvoiceDetailScreen } from '../modules/procurement/screens/SupplierInvoiceDetailScreen';
import { StoreScreen } from '../modules/inventory/screens/StoreScreen';
import { MaterialHistoryScreen } from '../modules/inventory/screens/MaterialHistoryScreen';
import { MaterialTraceScreen } from '../modules/inventory/screens/MaterialTraceScreen';
import { ProjectFinanceScreen } from '../modules/projectFinance/ProjectFinanceScreen';
import { SubcontractScreen } from '../modules/subcontract/SubcontractScreen';
import { SubcontractorDetailScreen } from '../modules/subcontract/screens/SubcontractorDetailScreen';
import { WorkOrderDetailScreen } from '../modules/subcontract/screens/WorkOrderDetailScreen';
import { CertificateDetailScreen } from '../modules/subcontract/screens/CertificateDetailScreen';
import { ProjectBillingScreen } from '../modules/billing/ProjectBillingScreen';
import { CommitmentsScreen } from '../modules/commitments/CommitmentsScreen';
import { ProjectDocumentsScreen } from '../modules/documents/ProjectDocumentsScreen';
import { QuantityViewScreen } from '../modules/project/screens/QuantityViewScreen';
import { HandoverAmcScreen } from '../modules/service/screens/HandoverAmcScreen';
import { TallyScreen } from '../modules/tally/TallyScreen';
import { NotesScreen } from '../modules/receivables/NotesScreen';
import { ClientReceiptsScreen } from '../modules/receivables/ClientReceiptsScreen';
import { ClientLedgerScreen } from '../modules/receivables/ClientLedgerScreen';
import { MyExpensesScreen } from '../modules/expense/screens/MyExpensesScreen';
import { ExpenseFormScreen } from '../modules/expense/screens/ExpenseFormScreen';
import { ExpensesToPayScreen } from '../modules/expense/screens/ExpensesToPayScreen';
import { ExpenseReportScreen } from '../modules/expense/screens/ExpenseReportScreen';
import { ProjectMilestonesScreen } from '../modules/project/screens/ProjectMilestonesScreen';
import { CommissioningScreen } from '../modules/commissioning/CommissioningScreen';
import { ProjectActivityScreen } from '../modules/activity/ProjectActivityScreen';
import { ActivityLogScreen } from '../modules/activity/ActivityLogScreen';
import { canSeeActivityLog } from '../modules/activity/activityApi';
import { AttendanceReportScreen } from '../modules/attendance/screens/AttendanceReportScreen';
import { AttendanceCalendarScreen } from '../modules/attendance/screens/AttendanceCalendarScreen';
import { ExpenseCategoriesScreen } from '../modules/expense/screens/ExpenseCategoriesScreen';
import { canPayExpenses, canSeeExpenseReport } from '../modules/expense/expenseApi';
import { VoucherLedgerScreen } from '../modules/expense/screens/VoucherLedgerScreen';
import { NewPurchaseOrderScreen } from '../modules/purchaseOrder/screens/NewPurchaseOrderScreen';
import { PurchaseOrderDetailScreen } from '../modules/purchaseOrder/screens/PurchaseOrderDetailScreen';
import { ProjectLotsScreen } from '../modules/purchaseOrder/screens/ProjectLotsScreen';
import { LotDetailScreen } from '../modules/receiving/screens/LotDetailScreen';
import { MaterialStatusScreen } from '../modules/receiving/screens/MaterialStatusScreen';
import { LocalPurchasesScreen } from '../modules/receiving/screens/LocalPurchasesScreen';
import { ProjectClosingScreen } from '../modules/project/screens/ProjectClosingScreen';
import { VariationsScreen } from '../modules/variation/screens/VariationsScreen';
import { SiteVerificationScreen } from '../modules/siteVerification/SiteVerificationScreen';
import { LocalPurchaseDetailScreen } from '../modules/localPurchase/screens/LocalPurchaseDetailScreen';
import { AllLocalPurchasesScreen } from '../modules/localPurchase/screens/AllLocalPurchasesScreen';
import { UsageScreen } from '../modules/material/screens/UsageScreen';
import { ReturnsScreen } from '../modules/material/screens/ReturnsScreen';
import { NewReturnScreen } from '../modules/material/screens/NewReturnScreen';
import { ReturnDetailScreen } from '../modules/material/screens/ReturnDetailScreen';
import { StockCountScreen } from '../modules/material/screens/StockCountScreen';
import { OverviewScreen } from '../modules/dashboard/screens/OverviewScreen';
import { OutboxScreen } from '../modules/profile/OutboxScreen';
import { AttendanceScreen } from '../modules/attendance/screens/AttendanceScreen';
import { TeamAttendanceScreen } from '../modules/attendance/screens/TeamAttendanceScreen';
import { PayrollScreen } from '../modules/payroll/screens/PayrollScreen';
import { PayrollRunScreen } from '../modules/payroll/screens/PayrollRunScreen';
import { PayrollPeopleScreen } from '../modules/payroll/screens/PayrollPeopleScreen';
import { MyPayslipsScreen } from '../modules/payroll/screens/MyPayslipsScreen';
import { InvoicesScreen } from '../modules/invoice/screens/InvoicesScreen';
import { InvoiceFormScreen } from '../modules/invoice/screens/InvoiceFormScreen';
import { InvoiceDetailScreen } from '../modules/invoice/screens/InvoiceDetailScreen';
import { CostingScreen } from '../modules/costing/CostingScreen';
import { ProjectCostScreen } from '../modules/costing/ProjectCostScreen';
import { CostLedgerScreen } from '../modules/costing/CostLedgerScreen';
import { ServiceScreen } from '../modules/service/screens/ServiceScreen';
import { NewTicketScreen } from '../modules/service/screens/NewTicketScreen';
import { TicketDetailScreen } from '../modules/service/screens/TicketDetailScreen';
import { AssetsScreen } from '../modules/service/screens/AssetsScreen';
import { CustomersScreen } from '../modules/service/screens/CustomersScreen';
import { SalesScreen } from '../modules/sales/screens/SalesScreen';
import { NewLeadScreen } from '../modules/sales/screens/NewLeadScreen';
import { LeadDetailScreen } from '../modules/sales/screens/LeadDetailScreen';
import { QuoteFormScreen } from '../modules/sales/screens/QuoteFormScreen';
import { MaterialReceivedScreen } from '../modules/deliveryChallan/screens/MaterialReceivedScreen';
import { ChallanImportScreen } from '../modules/deliveryChallan/screens/ChallanImportScreen';
import { MrImportScreen } from '../modules/requisition/screens/MrImportScreen';
import { ChallansScreen } from '../modules/deliveryChallan/screens/ChallansScreen';
import { ChallanDetailScreen } from '../modules/deliveryChallan/screens/ChallanDetailScreen';
import { CHALLAN_VIEWERS } from './navItems';
import { RedirectToSignIn } from './RedirectToSignIn';
import { canPaySuppliers, canSeePayables } from '../modules/supplierPayment/supplierPaymentApi';
import { PayablesScreen } from '../modules/supplierPayment/screens/PayablesScreen';
import { SupplierPaymentsScreen } from '../modules/supplierPayment/screens/SupplierPaymentsScreen';
import { SupplierPaymentFormScreen } from '../modules/supplierPayment/screens/SupplierPaymentFormScreen';
import { SupplierPaymentDetailScreen } from '../modules/supplierPayment/screens/SupplierPaymentDetailScreen';
import { SupplierLedgerScreen } from '../modules/supplierPayment/screens/SupplierLedgerScreen';
import { VendorDetailScreen } from '../modules/vendor/screens/VendorDetailScreen';
import { VendorRankingScreen } from '../modules/vendor/screens/VendorRankingScreen';
import { pageTitle } from '../shared/brand';
import { hasPayroll } from '../shared/permissions';
import { SettingsScreen } from '../modules/settings/screens/SettingsScreen';
import { UnitsScreen } from '../modules/settings/screens/UnitsScreen';
import { ClientsScreen } from '../modules/client/screens/ClientsScreen';
import { ClientFormScreen } from '../modules/client/screens/ClientFormScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const screenOptions = { headerShown: false, contentStyle: { backgroundColor: colors.surface } };
const glassOptions = { headerShown: false, contentStyle: { backgroundColor: 'transparent' } };

// Signed out: landing (web only) -> sign in / sign up. Any /app/... link redirects to sign in.
// Signed in with a temporary password: only "Set your password".
// Signed in: the app; screens the user has no permission for are not registered at all.
export function RootNavigator({ showLanding = Platform.OS === 'web', transparent = false }: { showLanding?: boolean; transparent?: boolean }) {
  const { isSignedIn, user, organization } = useAuth();

  if (isSignedIn && user?.mustChangePassword) {
    return (
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="SetPassword" component={ChangePasswordScreen} options={{ title: pageTitle('Set your password') }} />
      </Stack.Navigator>
    );
  }

  if (isSignedIn) {
    const manageTeam = can(user, PERMS.TEAM_MANAGE);
    const manageProjects = can(user, PERMS.PROJECT_MANAGE);
    const editBoq = canEditBoq(user);
    const payroll = can(user, PERMS.PAYROLL_MANAGE) && hasPayroll(organization);
    return (
      <Stack.Navigator initialRouteName="Dashboard" screenOptions={transparent ? glassOptions : screenOptions}>
        <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ title: pageTitle('Dashboard') }} />
        {(manageTeam || can(user, PERMS.TEAM_VIEW)) && <Stack.Screen name="Team" component={TeamScreen} options={{ title: pageTitle('Team') }} />}
        {manageTeam && <Stack.Screen name="AddMember" component={AddMemberScreen} options={{ title: pageTitle('Add member') }} />}
        {manageTeam && <Stack.Screen name="MemberDetail" component={MemberDetailScreen} options={{ title: pageTitle('Team member') }} />}
        <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={{ title: pageTitle('Change password') }} />
        <Stack.Screen name="Projects" component={ProjectsScreen} options={{ title: pageTitle('Projects') }} />
        {manageProjects && <Stack.Screen name="NewProject" component={ProjectFormScreen} options={{ title: pageTitle('New project') }} />}
        {manageProjects && <Stack.Screen name="Clients" component={ClientsScreen} options={{ title: pageTitle('Clients') }} />}
        {manageProjects && <Stack.Screen name="ClientForm" component={ClientFormScreen} options={{ title: pageTitle('Client') }} />}
        <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} options={{ title: pageTitle('Project') }} />
        <Stack.Screen name="ProjectWorkspace" component={ProjectWorkspaceScreen} options={{ title: pageTitle('Project overview') }} />
        <Stack.Screen name="ProjectReports" component={ProjectReportsScreen} options={{ title: pageTitle('Project reports') }} />
        {manageProjects && <Stack.Screen name="EditProject" component={ProjectFormScreen} options={{ title: pageTitle('Edit project') }} />}
        {manageProjects && <Stack.Screen name="ProjectTeam" component={ProjectTeamScreen} options={{ title: pageTitle('Project team') }} />}
        <Stack.Screen name="SiteDetail" component={SiteDetailScreen} options={{ title: pageTitle('Site') }} />
        <Stack.Screen name="Boqs" component={BoqsScreen} options={{ title: pageTitle('BOQ') }} />
        {editBoq && <Stack.Screen name="BoqImport" component={BoqImportScreen} options={{ title: pageTitle('Import BOQ') }} />}
        <Stack.Screen name="Requisitions" component={RequisitionsScreen} options={{ title: pageTitle('Material requests') }} />
        {can(user, PERMS.REQUISITION_CREATE) && <Stack.Screen name="NewRequisition" component={NewRequisitionScreen} options={{ title: pageTitle('New material request') }} />}
        {can(user, PERMS.REQUISITION_CREATE) && <Stack.Screen name="RequestMaterials" component={RequestMaterialsScreen} options={{ title: pageTitle('Request materials') }} />}
        <Stack.Screen name="RequisitionDetail" component={RequisitionDetailScreen} options={{ title: pageTitle('Material request') }} />
        {[PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) && <Stack.Screen name="MaterialReceived" component={MaterialReceivedScreen} options={{ title: pageTitle('Material received') }} />}
        {[PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) && <Stack.Screen name="ChallanImport" component={ChallanImportScreen} options={{ title: pageTitle('Supplier challan from Excel') }} />}
        {can(user, PERMS.REQUISITION_CREATE) && <Stack.Screen name="MrImport" component={MrImportScreen} options={{ title: pageTitle('Material request from Excel') }} />}
        {CHALLAN_VIEWERS.some((p) => can(user, p)) && <Stack.Screen name="Challans" component={ChallansScreen} options={{ title: pageTitle('Delivery challans') }} />}
        <Stack.Screen name="ChallanDetail" component={ChallanDetailScreen} options={{ title: pageTitle('Delivery challan') }} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: pageTitle('Notifications') }} />
        <Stack.Screen name="Reminders" component={RemindersScreen} options={{ title: pageTitle('Reminders') }} />
        {canSeeApprovals(user) && <Stack.Screen name="Approvals" component={ApprovalsScreen} options={{ title: pageTitle('My approvals') }} />}
        {canSeeApprovals(user) && <Stack.Screen name="Delegations" component={DelegationsScreen} options={{ title: pageTitle('Delegate approvals') }} />}
        {can(user, PERMS.APPROVAL_MANAGE) && <Stack.Screen name="ApprovalSettings" component={ApprovalSettingsScreen} options={{ title: pageTitle('Approval settings') }} />}
        <Stack.Screen name="ProjectLots" component={ProjectLotsScreen} options={{ title: pageTitle('Deliveries') }} />
        <Stack.Screen name="LotDetail" component={LotDetailScreen} options={{ title: pageTitle('Lot') }} />
        <Stack.Screen name="MaterialStatus" component={MaterialStatusScreen} options={{ title: pageTitle('Material status') }} />
        <Stack.Screen name="LocalPurchases" component={LocalPurchasesScreen} options={{ title: pageTitle('Local purchase') }} />
        <Stack.Screen name="ProjectClosing" component={ProjectClosingScreen} options={{ title: pageTitle('Closing check') }} />
        <Stack.Screen name="ProjectVariations" component={VariationsScreen} options={{ title: pageTitle('BOQ variations') }} />
        <Stack.Screen name="SiteVerification" component={SiteVerificationScreen} options={{ title: pageTitle('Site verification') }} />
        <Stack.Screen name="LocalPurchaseDetail" component={LocalPurchaseDetailScreen} options={{ title: pageTitle('Local purchase') }} />
        <Stack.Screen name="AllLocalPurchases" component={AllLocalPurchasesScreen} options={{ title: pageTitle('Local purchases') }} />
        <Stack.Screen name="Usage" component={UsageScreen} options={{ title: pageTitle('Installation log') }} />
        <Stack.Screen name="Returns" component={ReturnsScreen} options={{ title: pageTitle('Returns') }} />
        <Stack.Screen name="ProjectReturns" component={ReturnsScreen} options={{ title: pageTitle('Returns') }} />
        <Stack.Screen name="NewReturn" component={NewReturnScreen} options={{ title: pageTitle('Send material back') }} />
        <Stack.Screen name="ReturnDetail" component={ReturnDetailScreen} options={{ title: pageTitle('Return') }} />
        <Stack.Screen name="StockCount" component={StockCountScreen} options={{ title: pageTitle('Stock count') }} />
        <Stack.Screen name="Outbox" component={OutboxScreen} options={{ title: pageTitle('Saved on this device') }} />
        {can(user, PERMS.ATTENDANCE_SELF) && <Stack.Screen name="Attendance" component={AttendanceScreen} options={{ title: pageTitle('Attendance') }} />}
        {(can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT)) && <Stack.Screen name="Invoices" component={InvoicesScreen} options={{ title: pageTitle('Invoices') }} />}
        {(can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT)) && <Stack.Screen name="InvoiceForm" component={InvoiceFormScreen} options={{ title: pageTitle('Invoice') }} />}
        {(can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT)) && <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} options={{ title: pageTitle('Invoice') }} />}
        {canSeeCosting(user) && <Stack.Screen name="Costing" component={CostingScreen} options={{ title: pageTitle('Project costing') }} />}
        {/* A project manager with finance access on one project opens its costing from the workspace; the server refuses the others. */}
        {(canSeeCosting(user) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="ProjectCost" component={ProjectCostScreen} options={{ title: pageTitle('Costing') }} />}
        {canSeeCosting(user) && <Stack.Screen name="ProjectCostLedger" component={CostLedgerScreen} options={{ title: pageTitle('Cost statement') }} />}
        <Stack.Screen name="Service" component={ServiceScreen} options={{ title: pageTitle('Service') }} />
        <Stack.Screen name="TicketDetail" component={TicketDetailScreen} options={{ title: pageTitle('Service job') }} />
        {can(user, PERMS.SERVICE_MANAGE) && <Stack.Screen name="NewTicket" component={NewTicketScreen} options={{ title: pageTitle('New complaint') }} />}
        {can(user, PERMS.SERVICE_MANAGE) && <Stack.Screen name="ServiceAssets" component={AssetsScreen} options={{ title: pageTitle('Equipment') }} />}
        {[PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_MANAGE, PERMS.PROJECT_VIEW, PERMS.SALES_MANAGE].some((p) => can(user, p)) && <Stack.Screen name="Customers" component={CustomersScreen} options={{ title: pageTitle('Customers') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="Sales" component={SalesScreen} options={{ title: pageTitle('Sales') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="NewLead" component={NewLeadScreen} options={{ title: pageTitle('New enquiry') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="LeadDetail" component={LeadDetailScreen} options={{ title: pageTitle('Enquiry') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="QuoteForm" component={QuoteFormScreen} options={{ title: pageTitle('Quotation') }} />}
        {hasPayroll(organization) && <Stack.Screen name="Payslips" component={MyPayslipsScreen} options={{ title: pageTitle('My payslips') }} />}
        {payroll && <Stack.Screen name="Payroll" component={PayrollScreen} options={{ title: pageTitle('Payroll') }} />}
        {payroll && <Stack.Screen name="PayrollRun" component={PayrollRunScreen} options={{ title: pageTitle('Payroll') }} />}
        {payroll && <Stack.Screen name="PayrollPeople" component={PayrollPeopleScreen} options={{ title: pageTitle('Pay rates') }} />}
        {can(user, PERMS.ATTENDANCE_VIEW) && <Stack.Screen name="TeamAttendance" component={TeamAttendanceScreen} options={{ title: pageTitle('Team attendance') }} />}
        <Stack.Screen name="AttendanceCalendar" component={AttendanceCalendarScreen} options={{ title: pageTitle('Attendance calendar') }} />
        {can(user, PERMS.ATTENDANCE_VIEW) && <Stack.Screen name="AttendanceReport" component={AttendanceReportScreen} options={{ title: pageTitle('Attendance report') }} />}
        <Stack.Screen name="ProjectMilestones" component={ProjectMilestonesScreen} options={{ title: pageTitle('Schedule') }} />
        <Stack.Screen name="ProjectCommissioning" component={CommissioningScreen} options={{ title: pageTitle('Testing and commissioning') }} />
        <Stack.Screen name="ProjectActivity" component={ProjectActivityScreen} options={{ title: pageTitle('Project activity') }} />
        {canSeeActivityLog(user) && <Stack.Screen name="ActivityLog" component={ActivityLogScreen} options={{ title: pageTitle('Activity log') }} />}
        {can(user, PERMS.PROJECT_MANAGE) && <Stack.Screen name="Overview" component={OverviewScreen} options={{ title: pageTitle('Business overview') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="Vendors" component={VendorsScreen} options={{ title: pageTitle('Vendors') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="VendorDetail" component={VendorDetailScreen} options={{ title: pageTitle('Supplier') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="VendorRanking" component={VendorRankingScreen} options={{ title: pageTitle('Supplier performance') }} />}
        {canSeePayables(user) && <Stack.Screen name="Payables" component={PayablesScreen} options={{ title: pageTitle('Supplier payables') }} />}
        {canSeePayables(user) && <Stack.Screen name="SupplierPayments" component={SupplierPaymentsScreen} options={{ title: pageTitle('Supplier payments') }} />}
        {canSeePayables(user) && <Stack.Screen name="SupplierPaymentDetail" component={SupplierPaymentDetailScreen} options={{ title: pageTitle('Supplier payment') }} />}
        {canSeePayables(user) && <Stack.Screen name="SupplierLedger" component={SupplierLedgerScreen} options={{ title: pageTitle('Supplier ledger') }} />}
        {canPaySuppliers(user) && <Stack.Screen name="SupplierPaymentForm" component={SupplierPaymentFormScreen} options={{ title: pageTitle('Supplier payment') }} />}
        {(can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="PurchaseOrders" component={PurchaseOrdersScreen} options={{ title: pageTitle('Purchase orders') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="NewPurchaseOrder" component={NewPurchaseOrderScreen} options={{ title: pageTitle('New purchase order') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="PurchaseOrderDetail" component={PurchaseOrderDetailScreen} options={{ title: pageTitle('Purchase order') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="Procurement" component={ProcurementDashboardScreen} options={{ title: pageTitle('Purchase') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="PendingQuantities" component={PendingQuantitiesScreen} options={{ title: pageTitle('Pending quantities') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="Rfqs" component={RfqsScreen} options={{ title: pageTitle('RFQs') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="NewRfq" component={NewRfqScreen} options={{ title: pageTitle('Request quotations') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="RfqDetail" component={RfqDetailScreen} options={{ title: pageTitle('RFQ') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="RfqComparison" component={RfqComparisonScreen} options={{ title: pageTitle('Comparative statement') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="SelectionDetail" component={SelectionDetailScreen} options={{ title: pageTitle('Supplier selection') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="FollowUps" component={FollowUpsScreen} options={{ title: pageTitle('Pending deliveries') }} />}
        {(can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.SUPPLIER_INVOICE_VERIFY)) && <Stack.Screen name="SupplierInvoices" component={SupplierInvoicesScreen} options={{ title: pageTitle('Supplier invoices') }} />}
        {[PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY].some((p) => can(user, p)) && <Stack.Screen name="SupplierPrices" component={SupplierPricesScreen} options={{ title: pageTitle('Supplier price comparison') }} />}
        {([PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.APPROVAL_ACT].some((p) => can(user, p))) && <Stack.Screen name="PurchasePlan" component={PurchasePlanScreen} options={{ title: pageTitle('Purchase plan') }} />}
        {[PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="Subcontract" component={SubcontractScreen} options={{ title: pageTitle('Subcontractors') }} />}
        {[PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && (
          <>
            <Stack.Screen name="SubcontractorDetail" component={SubcontractorDetailScreen} options={{ title: pageTitle('Subcontractor') }} />
            <Stack.Screen name="SubcontractWorkOrder" component={WorkOrderDetailScreen} options={{ title: pageTitle('Work order') }} />
            <Stack.Screen name="SubcontractCertificate" component={CertificateDetailScreen} options={{ title: pageTitle('Certificate') }} />
          </>
        )}
        {(can(user, PERMS.INVOICE_EDIT) || can(user, PERMS.SUPPLIER_INVOICE_VERIFY)) && <Stack.Screen name="Tally" component={TallyScreen} options={{ title: pageTitle('Tally export') }} />}
        {[PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="Notes" component={NotesScreen} options={{ title: pageTitle('Credit & debit notes') }} />}
        {canSeeReceivables(user) && <Stack.Screen name="ClientReceipts" component={ClientReceiptsScreen} options={{ title: pageTitle('Client receipts') }} />}
        {canSeeReceivables(user) && <Stack.Screen name="ClientLedger" component={ClientLedgerScreen} options={{ title: pageTitle('Client ledger') }} />}
        <Stack.Screen name="MyExpenses" component={MyExpensesScreen} options={{ title: pageTitle('My expenses') }} />
        <Stack.Screen name="NewExpense" component={ExpenseFormScreen} options={{ title: pageTitle('New expense') }} />
        <Stack.Screen name="ExpenseForm" component={ExpenseFormScreen} options={{ title: pageTitle('Expense') }} />
        {canPayExpenses(user) && <Stack.Screen name="ExpensesToPay" component={ExpensesToPayScreen} options={{ title: pageTitle('Expenses to pay') }} />}
        {canSeeExpenseReport(user) && <Stack.Screen name="ExpenseReport" component={ExpenseReportScreen} options={{ title: pageTitle('Expense report') }} />}
        <Stack.Screen name="Vouchers" component={VoucherLedgerScreen} options={{ title: pageTitle('Vouchers') }} />
        {can(user, PERMS.SETTINGS_MANAGE) && <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: pageTitle('Settings') }} />}
        <Stack.Screen name="Units" component={UnitsScreen} options={{ title: pageTitle('Unit management') }} />
        {can(user, PERMS.SETTINGS_MANAGE) && <Stack.Screen name="ExpenseCategories" component={ExpenseCategoriesScreen} options={{ title: pageTitle('Expense categories') }} />}
        <Stack.Screen name="ProjectDocuments" component={ProjectDocumentsScreen} options={{ title: pageTitle('Project documents') }} />
        <Stack.Screen name="ProjectQuantities" component={QuantityViewScreen} options={{ title: pageTitle('Quantities') }} />
        {[PERMS.PROJECT_MANAGE, PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_VIEW, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="HandoverAmc" component={HandoverAmcScreen} options={{ title: pageTitle('Handover & AMC') }} />}
        {[PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="Commitments" component={CommitmentsScreen} options={{ title: pageTitle('Retention & guarantees') }} />}
        {[PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD].some((p) => can(user, p)) && <Stack.Screen name="ProjectBilling" component={ProjectBillingScreen} options={{ title: pageTitle('Client billing') }} />}
        {canSeeCosting(user) && (can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.REPORTS_VIEW)) && <Stack.Screen name="ProjectFinance" component={ProjectFinanceScreen} options={{ title: pageTitle('Estimate & profit') }} />}
        {(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="Store" component={StoreScreen} options={{ title: pageTitle('Store') }} />}
        {(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="MaterialHistory" component={MaterialHistoryScreen} options={{ title: pageTitle('Product history') }} />}
        {(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="MaterialTrace" component={MaterialTraceScreen} options={{ title: pageTitle('Traceability') }} />}
        {(can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.SUPPLIER_INVOICE_VERIFY)) && <Stack.Screen name="SupplierInvoiceDetail" component={SupplierInvoiceDetailScreen} options={{ title: pageTitle('Supplier invoice') }} />}
      </Stack.Navigator>
    );
  }

  return (
    <Stack.Navigator initialRouteName={showLanding ? 'Landing' : 'SignIn'} screenOptions={screenOptions}>
      {showLanding && <Stack.Screen name="Landing" component={LandingScreen} options={{ title: pageTitle('HVAC project management') }} />}
      <Stack.Screen name="SignIn" component={SignInScreen} options={{ title: pageTitle('Sign in') }} />
      {PROTECTED_ROUTES.map((name) => (
        <Stack.Screen key={name} name={name} component={RedirectToSignIn} />
      ))}
    </Stack.Navigator>
  );
}

// Which set of screens applies. The navigation container is re-created when this
// changes, so signing in, signing out or setting a password always starts clean.
export function navMode(isSignedIn: boolean, mustChangePassword?: boolean): NavMode {
  if (!isSignedIn) return 'signedOut';
  return mustChangePassword ? 'setPassword' : 'app';
}
